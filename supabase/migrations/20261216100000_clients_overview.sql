-- =============================================================================
-- Lista de clientes como no Zappy (falhas do Zappy, parte 3a)
--
-- Uma linha por cliente com a última vinda, a próxima marcação e o estado:
--   * Potencial — nunca veio (nenhuma consulta "Chegou"/"Concluída" nem aula com presença);
--   * Ativo     — veio nos últimos 6 meses ou tem alguma coisa marcada;
--   * Perdido   — a última vinda foi há mais de 6 meses e não tem nada marcado.
-- SECURITY INVOKER: o RLS de clientes, marcações e aulas aplica-se a quem pergunta
-- (quem só vê a própria agenda só conta as próprias marcações).
-- Também a permissão nova `clients.export` (exportar a lista; só administrador e gerente).
-- =============================================================================

insert into public.permissions (code, description) values
  ('clients.export', 'Clientes: exportar a lista (Excel/CSV)');
insert into public.role_permissions (role_id, permission_code) values
  ('admin', 'clients.export'),
  ('manager', 'clients.export');

create function public.clients_overview(
  p_q           text default null,
  p_contact_ids uuid[] default null,
  p_letter      text default null,
  p_status      text default null,
  p_birthdays   boolean default false,
  p_inactive    boolean default false,
  p_limit       integer default 50,
  p_offset      integer default 0
)
returns table (
  id uuid, full_name text, nif text, legacy_ref text, birth_date date,
  sex text, is_active boolean, created_at timestamptz,
  last_visit timestamptz, next_visit timestamptz, status text, total bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with base as (
    select c.id, c.full_name, c.nif, c.legacy_ref, c.birth_date, c.sex, c.is_active, c.created_at,
           greatest(
             (select max(a.starts_at) from public.appointments a
               where a.client_id = c.id and a.status in ('arrived', 'completed') and a.starts_at <= now()),
             (select max(s.starts_at) from public.class_enrollments e
               join public.class_sessions s on s.id = e.session_id
               where e.client_id = c.id and e.status = 'attended' and s.starts_at <= now())
           ) as last_visit,
           least(
             (select min(a.starts_at) from public.appointments a
               where a.client_id = c.id and a.starts_at > now()
                 and a.status in ('pending', 'confirmed')),
             (select min(s.starts_at) from public.class_enrollments e
               join public.class_sessions s on s.id = e.session_id
               where e.client_id = c.id and e.status = 'booked' and s.starts_at > now()
                 and s.status = 'scheduled')
           ) as next_visit
      from public.clients c
     where c.is_active = not p_inactive
       and (
         length(btrim(coalesce(p_q, ''))) < 2
         or c.full_name ilike '%' || btrim(p_q) || '%'
         or c.nif = regexp_replace(p_q, '\D', '', 'g')
         or c.legacy_ref = btrim(p_q)
         or c.id = any (coalesce(p_contact_ids, '{}'::uuid[]))
       )
       and (
         p_letter is null
         or upper(translate(left(btrim(c.full_name), 1), 'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ',
                                                     'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC'))
            = upper(left(p_letter, 1))
       )
       and (
         not p_birthdays
         or (c.birth_date is not null
             and extract(month from c.birth_date)
                 = extract(month from (now() at time zone 'Europe/Lisbon')))
       )
  ),
  classified as (
    select b.*,
           case
             when b.last_visit is null and b.next_visit is null then 'potential'
             when b.next_visit is not null or b.last_visit >= now() - interval '6 months' then 'active'
             else 'lost'
           end as status
      from base b
  ),
  filtered as (
    select * from classified f where p_status is null or f.status = p_status
  )
  select f.id, f.full_name, f.nif, f.legacy_ref, f.birth_date, f.sex, f.is_active, f.created_at,
         f.last_visit, f.next_visit, f.status, count(*) over () as total
    from filtered f
   order by case when p_birthdays then extract(day from f.birth_date) end,
            lower(f.full_name), f.id
   limit least(greatest(coalesce(p_limit, 50), 1), 5000)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke all on function public.clients_overview(text, uuid[], text, text, boolean, boolean, integer, integer)
  from public, anon;
grant execute on function public.clients_overview(text, uuid[], text, text, boolean, boolean, integer, integer)
  to authenticated;

-- Registo de cada exportação (quem e quando; nunca os dados).
create function public.log_clients_export()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not rls.has_permission('clients.export') then
    raise exception 'Sem permissão para exportar clientes.' using errcode = '42501';
  end if;
  perform audit.record_view('public', 'clients_export', null);
end;
$$;
revoke all on function public.log_clients_export() from public, anon;
grant execute on function public.log_clients_export() to authenticated;

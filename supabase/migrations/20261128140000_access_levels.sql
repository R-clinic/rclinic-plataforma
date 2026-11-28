-- =============================================================================
-- Níveis de acesso da equipa (como no Zappy) e opções por colaborador.
--
--  * Novos perfis: Gerente, Receção só com agenda e clientes, Profissional que
--    não vê contactos e Profissional só de consulta.
--  * Nova permissão `clients.contacts` (telefone e email dos clientes). Sem ela a
--    BASE DE DADOS esconde essas colunas: o acesso direto a `clients` deixa de
--    incluir telefone/email e passa a haver funções que só os devolvem a quem tem
--    a permissão.
--  * Por colaborador: tem agenda própria, aceita marcações online e ordem na agenda.
-- =============================================================================

-- 1. Perfis -------------------------------------------------------------------
alter table public.roles
  add column sort        smallint not null default 100,
  add column description text check (length(description) <= 200);

insert into public.permissions (code, description) values
  ('clients.contacts', 'Ver o telefone e o email dos clientes');

insert into public.roles (id, name, is_system, sort, description) values
  ('manager', 'Gerente', true, 2,
   'Tudo menos a equipa e as permissões, a auditoria e os comprovativos de saúde.'),
  ('reception_basic', 'Receção — só agenda e clientes', true, 4,
   'Agenda de todos e fichas de clientes. Sem Pilates, pagamentos nem definições.'),
  ('clinician_no_contacts', 'Profissional — não vê contactos', true, 6,
   'Como o Profissional, mas não vê o telefone nem o email dos clientes.'),
  ('clinician_readonly', 'Profissional — só consulta, sem contactos', true, 7,
   'Vê a própria agenda e os nomes dos clientes. Não marca, não edita, não vê contactos.');

update public.roles set name = 'Administrador', sort = 1,
  description = 'Tudo, incluindo a equipa, as permissões, os relatórios e a auditoria.'
 where id = 'admin';
update public.roles set name = 'Receção — completa', sort = 3,
  description = 'Agenda e clientes de todos, Pilates e pagamentos.'
 where id = 'reception';
update public.roles set name = 'Profissional', sort = 5,
  description = 'A própria agenda (marcar e alterar) e os clientes.'
 where id = 'clinician';
update public.roles set name = 'Instrutor de Pilates', sort = 8,
  description = 'A própria agenda, as aulas de Pilates e as presenças.'
 where id = 'pilates_instructor';

-- Quem já via os clientes continua a ver os contactos.
insert into public.role_permissions (role_id, permission_code) values
  ('admin', 'clients.contacts'),
  ('reception', 'clients.contacts'),
  ('clinician', 'clients.contacts'),
  ('pilates_instructor', 'clients.contacts');

insert into public.role_permissions (role_id, permission_code)
select 'manager', code from public.permissions
 where code not in ('staff.manage', 'audit.view', 'hr.sensitive', 'reports.billing',
                    'clinical.access');

insert into public.role_permissions (role_id, permission_code) values
  ('reception_basic', 'agenda.view_all'),
  ('reception_basic', 'agenda.manage'),
  ('reception_basic', 'agenda.outside_hours'),
  ('reception_basic', 'clients.view'),
  ('reception_basic', 'clients.manage'),
  ('reception_basic', 'clients.contacts'),
  ('clinician_no_contacts', 'agenda.view_own'),
  ('clinician_no_contacts', 'agenda.manage_own'),
  ('clinician_no_contacts', 'agenda.outside_hours'),
  ('clinician_no_contacts', 'clients.view'),
  ('clinician_no_contacts', 'clinical.access'),
  ('clinician_readonly', 'agenda.view_own'),
  ('clinician_readonly', 'clients.view');

-- 2. Opções por colaborador ------------------------------------------------------
alter table public.staff_members
  add column has_agenda     boolean  not null default true,
  add column online_booking boolean  not null default true,
  add column agenda_sort    smallint not null default 0 check (agenda_sort between 0 and 999);
comment on column public.staff_members.has_agenda is
  'Tem coluna própria na agenda (a receção normalmente não tem).';
comment on column public.staff_members.online_booking is
  'Os clientes podem escolhê-lo ao marcar online (portal).';
comment on column public.staff_members.agenda_sort is
  'Ordem da coluna na agenda (menor primeiro; empate → nome).';

-- Até aqui, só tinha coluna na agenda quem tinha especialidade.
update public.staff_members s
   set has_agenda = exists (select 1 from public.staff_disciplines d where d.staff_id = s.id);

-- 3. Portal: só profissionais com agenda e marcações online ----------------------
create or replace function public.portal_services()
returns table (id uuid, name text, discipline text, duration_min smallint, price_cents integer,
               requires_confirmation boolean, staff jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.name, d.name, s.duration_min, s.price_cents, s.requires_confirmation,
         coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.display_name)
                                    order by m.agenda_sort, m.display_name)
                     from public.staff_services ss
                     join public.staff_members m
                       on m.id = ss.staff_id and m.is_active and m.has_agenda and m.online_booking
                    where ss.service_id = s.id), '[]'::jsonb)
    from public.services s
    join public.disciplines d on d.id = s.discipline_id
   where private.current_client_id() is not null
     and (select is_open from public.portal_settings)
     and private.portal_can_book_service(private.current_client_id(), s.id)
   order by d.sort, s.name;
$$;

create or replace function private.portal_slots(p_service uuid, p_staff uuid, p_day date)
returns table (starts_at timestamptz, staff_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_set  public.portal_settings%rowtype;
  v_svc  public.services%rowtype;
  v_now  timestamptz := now();
  v_today date := (now() at time zone 'Europe/Lisbon')::date;
begin
  select * into v_set from public.portal_settings;
  select * into v_svc from public.services where id = p_service and is_active;
  if v_svc.id is null
     or p_day < v_today
     or p_day > v_today + v_set.max_days_ahead
     or exists (select 1 from public.clinic_closures where day = p_day) then
    return;
  end if;

  return query
  with staff as (
    select m.id
      from public.staff_services ss
      join public.staff_members m
        on m.id = ss.staff_id and m.is_active and m.has_agenda and m.online_booking
     where ss.service_id = p_service
       and (p_staff is null or m.id = p_staff)
  ),
  candidates as (
    select st.id as staff_id,
           t at time zone 'Europe/Lisbon' as s
      from staff st
      join public.working_hours w
        on w.staff_id = st.id and w.weekday = extract(isodow from p_day)
      cross join lateral generate_series(
        p_day + w.start_time,
        p_day + w.end_time - make_interval(mins => v_svc.duration_min),
        interval '15 minutes') as t
  )
  select c.s, c.staff_id
    from candidates c
   where c.s >= v_now + make_interval(mins => v_set.min_lead_minutes)
     and private.portal_staff_free(
           c.staff_id,
           tstzrange(c.s, c.s + make_interval(mins => v_svc.duration_min + v_svc.buffer_min), '[)'))
     and (select (not r.needs_room) or r.room is not null
            from private.portal_pick_room(
                   p_service, c.staff_id,
                   tstzrange(c.s, c.s + make_interval(mins => v_svc.duration_min + v_svc.buffer_min), '[)')) r)
   order by c.s, c.staff_id;
end;
$$;

-- 4. Contactos dos clientes só com `clients.contacts` -----------------------------
-- O acesso à tabela passa a ser por colunas: tudo menos telefone e email.
-- (Coluna nova em `clients` → acrescentar aqui um GRANT, senão a equipa não a lê.)
revoke select on public.clients from authenticated;
grant select (id, full_name, nif, birth_date, legacy_ref, preferred_staff_id, agenda_note,
              billing_name, billing_address, postal_code, city, source, is_active,
              created_at, updated_at, user_id)
  on public.clients to authenticated;

create function private.can_see_contacts()
returns boolean
language sql
stable
set search_path = ''
as $$
  select rls.has_permission('clients.view') and rls.has_permission('clients.contacts');
$$;
revoke all on function private.can_see_contacts() from public, anon, authenticated;

-- Telefone e email de vários clientes (vazio para quem não tem a permissão).
create function public.client_contacts(p_ids uuid[])
returns table (id uuid, phone_e164 text, phone_alt_e164 text, email text)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.phone_e164, c.phone_alt_e164, c.email
    from public.clients c
   where private.can_see_contacts()
     and c.id = any (p_ids[1:500]);
$$;

-- Clientes com este telefone ou cujo email contém este texto (pesquisa).
create function public.client_ids_by_contact(p_phone text default null, p_email text default null)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.id
    from public.clients c
   where private.can_see_contacts()
     and ((p_phone is not null and (c.phone_e164 = p_phone or c.phone_alt_e164 = p_phone))
          or (length(p_email) >= 2 and position(lower(p_email) in lower(c.email)) > 0))
   limit 200;
$$;

-- Possíveis duplicados ao criar/editar uma ficha (só avisa; familiares partilham
-- contactos). Quem não vê contactos recebe o nome e o que coincide, sem os contactos.
create function public.client_duplicates(p_phone text default null, p_email text default null,
                                         p_nif text default null, p_exclude uuid default null)
returns table (id uuid, full_name text, phone_e164 text, email text, nif text, matched text[])
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.full_name,
         case when private.can_see_contacts() then c.phone_e164 end,
         case when private.can_see_contacts() then c.email end,
         c.nif,
         array_remove(array[
           case when p_phone is not null
                 and (c.phone_e164 = p_phone or c.phone_alt_e164 = p_phone) then 'phone' end,
           case when p_email is not null and lower(c.email) = lower(p_email) then 'email' end,
           case when p_nif is not null and c.nif = p_nif then 'nif' end
         ], null)
    from public.clients c
   where rls.has_permission('clients.view')
     and (p_exclude is null or c.id <> p_exclude)
     and ((p_phone is not null and (c.phone_e164 = p_phone or c.phone_alt_e164 = p_phone))
          or (p_email is not null and lower(c.email) = lower(p_email))
          or (p_nif is not null and c.nif = p_nif))
   order by c.full_name
   limit 5;
$$;

revoke all on function public.client_contacts(uuid[]) from public, anon;
revoke all on function public.client_ids_by_contact(text, text) from public, anon;
revoke all on function public.client_duplicates(text, text, text, uuid) from public, anon;
grant execute on function public.client_contacts(uuid[]) to authenticated, service_role;
grant execute on function public.client_ids_by_contact(text, text) to authenticated, service_role;
grant execute on function public.client_duplicates(text, text, text, uuid) to authenticated, service_role;

-- Quem não vê os contactos também não os muda (pela API).
create function private.clients_contacts_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated'
     and (new.phone_e164, new.phone_alt_e164, new.email)
         is distinct from (old.phone_e164, old.phone_alt_e164, old.email)
     and not rls.has_permission('clients.contacts') then
    raise exception 'sem permissão para alterar contactos'
      using errcode = 'insufficient_privilege', hint = 'contacts';
  end if;
  return new;
end;
$$;
revoke all on function private.clients_contacts_guard() from public, anon, authenticated;

create trigger clients_contacts_guard
  before update on public.clients
  for each row execute function private.clients_contacts_guard();

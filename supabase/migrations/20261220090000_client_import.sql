-- =============================================================================
-- Migração do Zappy, parte 1: importar a lista de clientes (Fase 7)
--
-- O ficheiro exportado do Zappy é lido no navegador de quem importa (nunca é guardado
-- nem enviado inteiro); a app valida cada linha e manda-as aos bocados para
-- `clients_import`. Cada importação fica em `client_imports` (quem, quando, números;
-- nunca dados de clientes) e cada ficha criada leva `clients.import_id`.
--
--  * N.º do Zappy (`legacy_ref`) que já exista → a linha é saltada (pode repetir-se a
--    importação sem criar fichas a dobrar).
--  * Duplicados por telemóvel/email/NIF **não** se juntam sozinhos (familiares partilham
--    contactos): a app mostra-os e a receção usa «Juntar fichas».
--  * `clients.legacy_last_visit`: a última vinda segundo o Zappy, para a lista de
--    clientes saber quem é Ativo/Perdido antes de haver marcações aqui.
--  * Permissão nova `clients.import` (só o administrador).
-- =============================================================================

insert into public.permissions (code, description) values
  ('clients.import', 'Clientes: importar fichas de outro programa (Zappy)');
insert into public.role_permissions (role_id, permission_code) values
  ('admin', 'clients.import');

create table public.client_imports (
  id          uuid primary key default gen_random_uuid(),
  source      text not null default 'zappy' check (source in ('zappy')),
  created_by  uuid references public.staff_members (id) on delete set null,
  created_at  timestamptz not null default now(),
  total_rows  integer not null check (total_rows between 0 and 100000)
);
comment on table public.client_imports is
  'Importações de clientes (Zappy): só números, nunca dados de clientes. Fichas criadas = clients.import_id.';

alter table public.client_imports enable row level security;
create policy client_imports_select on public.client_imports
  for select to authenticated using (rls.has_permission('clients.import'));
-- Escritas só por client_import_start (as fichas criadas contam-se por clients.import_id).
grant select on public.client_imports to authenticated;
select audit.track('public.client_imports');

alter table public.clients
  add column import_id uuid references public.client_imports (id) on delete set null,
  add column legacy_last_visit date
    check (legacy_last_visit is null or legacy_last_visit >= date '1990-01-01');
comment on column public.clients.import_id is 'Importação que criou a ficha (Zappy).';
comment on column public.clients.legacy_last_visit is
  'Última vinda segundo o programa antigo (Zappy); conta para o estado na lista.';
grant select (import_id, legacy_last_visit) on public.clients to authenticated;

create index clients_legacy_ref_idx on public.clients (legacy_ref) where legacy_ref is not null;
create index clients_import_idx on public.clients (import_id) where import_id is not null;

-- Começar uma importação (devolve o id para as chamadas seguintes).
create function public.client_import_start(p_total integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not rls.has_permission('clients.import') then
    raise exception 'Sem permissão para importar clientes.' using errcode = '42501';
  end if;
  insert into public.client_imports (created_by, total_rows)
  values (rls.current_staff_id(), greatest(coalesce(p_total, 0), 0))
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.client_import_start(integer) from public, anon;
grant execute on function public.client_import_start(integer) to authenticated;

-- Um bocado de linhas (até 500). SECURITY INVOKER: o RLS de `clients` e a regra dos
-- contactos aplicam-se a quem importa. Devolve {created, skipped, skipped_refs}.
create function public.clients_import(p_import uuid, p_rows jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_total   integer;
  v_created integer;
  v_skipped text[];
begin
  if not rls.has_permission('clients.import') then
    raise exception 'Sem permissão para importar clientes.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'Linhas inválidas.' using errcode = '22023';
  end if;
  v_total := jsonb_array_length(p_rows);
  if v_total > 500 then
    raise exception 'No máximo 500 linhas de cada vez.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.client_imports i where i.id = p_import) then
    raise exception 'Importação desconhecida.' using errcode = '22023';
  end if;

  with rows as (
    select x.ord::integer as ord, r.full_name, r.phone_e164, r.phone_alt_e164, lower(r.email) as email,
           r.nif, r.birth_date, nullif(btrim(r.legacy_ref), '') as legacy_ref, r.billing_address,
           r.postal_code, r.city, r.source, r.sex, r.profession, r.legacy_last_visit
      from jsonb_array_elements(p_rows) with ordinality as x(elem, ord)
      cross join lateral jsonb_to_record(x.elem) as r(
        full_name text, phone_e164 text, phone_alt_e164 text, email text, nif text,
        birth_date date, legacy_ref text, billing_address text, postal_code text, city text,
        source text, sex text, profession text, legacy_last_visit date
      )
  ),
  marked as (
    -- Saltada: n.º do Zappy que já existe, ou repetido mais acima neste bocado.
    select r.*,
           r.legacy_ref is not null
           and (exists (select 1 from public.clients c where c.legacy_ref = r.legacy_ref)
                or exists (select 1 from rows o where o.legacy_ref = r.legacy_ref and o.ord < r.ord))
             as skip
      from rows r
  ),
  ins as (
    insert into public.clients (
      full_name, phone_e164, phone_alt_e164, email, nif, birth_date, legacy_ref,
      billing_address, postal_code, city, source, sex, profession, legacy_last_visit, import_id
    )
    select m.full_name, m.phone_e164, m.phone_alt_e164, m.email, m.nif, m.birth_date, m.legacy_ref,
           m.billing_address, m.postal_code, m.city, m.source, m.sex, m.profession,
           m.legacy_last_visit, p_import
      from marked m
     where not m.skip
     order by m.ord
    returning 1
  )
  select (select count(*) from ins)::integer,
         coalesce((select array_agg(m.legacy_ref order by m.ord) from marked m where m.skip), '{}')
    into v_created, v_skipped;

  return jsonb_build_object('created', v_created, 'skipped', v_total - v_created,
                            'skipped_refs', to_jsonb(v_skipped));
end;
$$;
revoke all on function public.clients_import(uuid, jsonb) from public, anon;
grant execute on function public.clients_import(uuid, jsonb) to authenticated;

-- Juntar fichas: a que fica guarda a última vinda do Zappy mais recente das duas.
create function private.clients_merged_last_visit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.merged_into is not null and old.merged_into is null and new.legacy_last_visit is not null then
    update public.clients
       set legacy_last_visit = greatest(legacy_last_visit, new.legacy_last_visit)
     where id = new.merged_into;
  end if;
  return null;
end;
$$;
create trigger clients_merged_last_visit
  after update of merged_into on public.clients
  for each row execute function private.clients_merged_last_visit();

-- Lista de clientes: a última vinda conta também com a do Zappy.
create or replace function public.clients_overview(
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
               where e.client_id = c.id and e.status = 'attended' and s.starts_at <= now()),
             (c.legacy_last_visit::timestamp at time zone 'Europe/Lisbon')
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

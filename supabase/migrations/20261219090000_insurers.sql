-- Seguros e subsistemas (Fase 5, partes 1 e 2: sem convenção direta).
-- A clínica não tem convenções: o utente paga tudo e pede o reembolso à entidade.
-- Aqui só se guarda a entidade e o n.º de beneficiário (para os documentos de reembolso)
-- e o código de cada serviço (o que a entidade pede na declaração).

-- Entidades (Definições → Seguros e subsistemas).
create table public.insurers (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(btrim(name)) between 1 and 80),
  kind       text not null default 'insurer' check (kind in ('insurer', 'subsystem', 'other')),
  is_active  boolean not null default true,
  sort       integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index insurers_name_key on public.insurers (lower(btrim(name)));

create trigger insurers_updated_at
  before update on public.insurers
  for each row execute function private.set_updated_at();

alter table public.insurers enable row level security;
create policy insurers_select on public.insurers
  for select to authenticated using (rls.is_staff());
create policy insurers_insert on public.insurers
  for insert to authenticated with check (rls.has_permission('catalog.manage'));
create policy insurers_update on public.insurers
  for update to authenticated
  using (rls.has_permission('catalog.manage')) with check (rls.has_permission('catalog.manage'));
-- Nada se apaga: desativa-se (os seguros dos clientes apontam para cá).
select audit.track('public.insurers');

-- Seguros de cada cliente.
create table public.client_insurances (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid not null references public.clients (id),
  insurer_id    uuid not null references public.insurers (id),
  member_number text check (member_number is null or length(btrim(member_number)) between 1 and 40),
  valid_until   date,
  is_active     boolean not null default true,
  created_by    uuid references public.staff_members (id) default rls.current_staff_id(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index client_insurances_client_idx on public.client_insurances (client_id);
create index client_insurances_insurer_idx on public.client_insurances (insurer_id);

create trigger client_insurances_updated_at
  before update on public.client_insurances
  for each row execute function private.set_updated_at();

alter table public.client_insurances enable row level security;
create policy client_insurances_select on public.client_insurances
  for select to authenticated using (rls.has_permission('clients.view'));
create policy client_insurances_insert on public.client_insurances
  for insert to authenticated with check (rls.has_permission('clients.manage'));
create policy client_insurances_update on public.client_insurances
  for update to authenticated
  using (rls.has_permission('clients.manage')) with check (rls.has_permission('clients.manage'));
-- Sem delete: terminar = is_active false (fica o histórico).
select audit.track('public.client_insurances');

-- Código do serviço para a entidade (opcional; vai na declaração para reembolso).
alter table public.services
  add column insurance_code text
  check (insurance_code is null or length(btrim(insurance_code)) between 1 and 20);

-- Juntar fichas: os seguros também passam para a ficha que fica.
create or replace function private.client_merge_tables()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'public.appointments', 'public.manual_payments', 'public.client_packs', 'public.invoice_jobs',
    'public.class_memberships', 'public.class_enrollments', 'public.credit_ledger', 'public.waitlist_entries',
    'public.pilates_plans', 'public.booking_waitlist', 'public.client_consents', 'public.message_outbox',
    'public.client_insurances',
    'clinical.episodes', 'clinical.entries', 'clinical.alerts', 'clinical.access_grants',
    'clinical.restricted_authorizations', 'clinical.attachments', 'clinical.consents',
    'clinical.questionnaires', 'clinical.documents', 'clinical.exercise_plans'
  ];
$$;
revoke all on function private.client_merge_tables() from public;

create or replace function public.client_merge_preview(p_keep uuid, p_merge uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_counts jsonb := '{}'::jsonb;
  v_table text;
  v_n bigint;
  v_group text;
begin
  if not (rls.has_permission('clients.merge') and rls.has_permission('clients.manage')) then
    raise exception 'Sem permissão para juntar fichas.' using errcode = '42501';
  end if;
  foreach v_table in array private.client_merge_tables() loop
    execute format('select count(*) from %s where client_id = $1', v_table) into v_n using p_merge;
    v_group := case
      when v_table = 'public.appointments' then 'appointments'
      when v_table in ('public.manual_payments', 'public.invoice_jobs') then 'payments'
      when v_table = 'public.client_packs' then 'packs'
      when v_table in ('public.class_memberships', 'public.class_enrollments', 'public.credit_ledger',
                       'public.waitlist_entries', 'public.pilates_plans') then 'pilates'
      when v_table = 'public.booking_waitlist' then 'waitlist'
      when v_table in ('public.client_consents', 'public.message_outbox') then 'messages'
      when v_table = 'public.client_insurances' then 'insurances'
      else 'clinical'
    end;
    v_counts := jsonb_set(v_counts, array[v_group], to_jsonb(coalesce((v_counts ->> v_group)::bigint, 0) + v_n));
  end loop;
  return jsonb_build_object('counts', v_counts, 'conflict', private.client_merge_conflict(p_keep, p_merge));
end;
$$;
revoke all on function public.client_merge_preview(uuid, uuid) from public, anon;
grant execute on function public.client_merge_preview(uuid, uuid) to authenticated;

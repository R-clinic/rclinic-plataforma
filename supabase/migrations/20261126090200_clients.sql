-- =============================================================================
-- Fase 1 — Clientes (dados administrativos)
--
-- NADA clínico nesta tabela. A ficha clínica vive num esquema separado (Fase 6).
-- =============================================================================

create table public.clients (
  id                 uuid primary key default gen_random_uuid(),
  full_name          text not null check (length(btrim(full_name)) between 2 and 120),
  phone_e164         text check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  phone_alt_e164     text check (phone_alt_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  email              text check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  nif                text check (nif ~ '^[0-9]{9}$'),
  birth_date         date check (birth_date >= date '1900-01-01'),
  legacy_ref         text check (length(legacy_ref) <= 40),
  preferred_staff_id uuid references public.staff_members (id) on delete set null,
  agenda_note        text check (length(agenda_note) <= 300),
  billing_name       text check (length(billing_name) <= 120),
  billing_address    text check (length(billing_address) <= 200),
  postal_code        text check (postal_code ~ '^[0-9]{4}-[0-9]{3}$'),
  city               text check (length(city) <= 80),
  source             text check (length(source) <= 60),
  is_active          boolean not null default true,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
comment on table public.clients is 'Clientes/utentes: só dados administrativos. Nunca dados clínicos.';
comment on column public.clients.agenda_note is 'Observação curta visível na agenda (não clínica).';
comment on column public.clients.legacy_ref is 'N.º de cliente no Zappy (migração).';

-- Para encontrar duplicados (não são únicos: membros da família podem partilhar contactos).
create index clients_phone_idx on public.clients (phone_e164) where phone_e164 is not null;
create index clients_email_idx on public.clients (lower(email)) where email is not null;
create index clients_nif_idx on public.clients (nif) where nif is not null;
create index clients_name_idx on public.clients (lower(full_name));

create trigger clients_updated_at
  before update on public.clients
  for each row execute function private.set_updated_at();

alter table public.clients enable row level security;

create policy clients_select on public.clients
  for select to authenticated using (rls.has_permission('clients.view'));
create policy clients_insert on public.clients
  for insert to authenticated with check (rls.has_permission('clients.manage'));
create policy clients_update on public.clients
  for update to authenticated
  using (rls.has_permission('clients.manage'))
  with check (rls.has_permission('clients.manage'));
-- Sem DELETE: clientes desativam-se (is_active = false).

select audit.track('public.clients');

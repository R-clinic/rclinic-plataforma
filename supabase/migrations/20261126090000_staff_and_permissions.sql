-- =============================================================================
-- Fase 1 — Equipa, perfis e permissões
--
-- Modelo: cada membro da equipa tem UM perfil (role) com um conjunto de
-- permissões. O administrador pode, além disso, dar ou tirar permissões a uma
-- pessoa concreta (staff_permission_overrides). Tudo é verificado pela base de
-- dados (RLS), não só pela app.
--
-- Acesso da equipa exige sessão com 2.º fator (aal2).
-- =============================================================================

-- Esquema para as funções usadas nas regras de acesso. O authenticated precisa
-- de as executar (as políticas RLS correm com os privilégios de quem consulta),
-- mas o esquema NÃO é exposto pela API (só `public` o é).
create schema if not exists rls;
comment on schema rls is 'Funções usadas pelas regras de acesso (RLS). Não expostas pela API.';
revoke all on schema rls from public, anon;
grant usage on schema rls to authenticated, service_role;

-- Por omissão, anónimos não têm acesso a tabelas novas em public.
-- (O portal público da Fase 2 recebe GRANTs explícitos e mínimos.)
alter default privileges for role postgres in schema public
  revoke all on tables from anon;

-- Atualiza `updated_at` automaticamente.
create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Perfis e permissões
-- -----------------------------------------------------------------------------
create table public.roles (
  id         text primary key check (id ~ '^[a-z_]{2,40}$'),
  name       text not null,
  is_system  boolean not null default false,
  created_at timestamptz not null default now()
);
comment on table public.roles is 'Perfis da equipa (administrador, receção, profissional, instrutor…).';

create table public.permissions (
  code        text primary key check (code ~ '^[a-z_]+\.[a-z_]+$'),
  description text not null
);
comment on table public.permissions is 'Catálogo fixo de permissões que a app conhece.';

create table public.role_permissions (
  role_id         text not null references public.roles (id) on delete cascade,
  permission_code text not null references public.permissions (code) on delete cascade,
  primary key (role_id, permission_code)
);

create table public.staff_members (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid unique references auth.users (id) on delete set null,
  full_name      text not null check (length(btrim(full_name)) between 2 and 120),
  display_name   text not null check (length(btrim(display_name)) between 1 and 40),
  email          text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role_id        text not null references public.roles (id),
  calendar_color text not null default '#1f5fa8' check (calendar_color ~ '^#[0-9a-f]{6}$'),
  is_active      boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
comment on table public.staff_members is 'Membros da equipa. calendar_color = cor do profissional na agenda.';
create unique index staff_members_email_key on public.staff_members (lower(email));

create trigger staff_members_updated_at
  before update on public.staff_members
  for each row execute function private.set_updated_at();

create table public.staff_permission_overrides (
  staff_id        uuid not null references public.staff_members (id) on delete cascade,
  permission_code text not null references public.permissions (code) on delete cascade,
  granted         boolean not null,
  primary key (staff_id, permission_code)
);
comment on table public.staff_permission_overrides is
  'Exceções por pessoa: granted=true dá a permissão, granted=false tira-a (sobrepõe-se ao perfil).';

-- -----------------------------------------------------------------------------
-- Funções de acesso
-- -----------------------------------------------------------------------------
create function rls.has_mfa()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2';
$$;

create function rls.current_staff_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.id
    from public.staff_members s
   where s.user_id = auth.uid()
     and s.is_active;
$$;

-- Membro ativo da equipa COM 2.º fator.
create function rls.is_staff()
returns boolean
language sql
stable
set search_path = ''
as $$
  select rls.has_mfa() and rls.current_staff_id() is not null;
$$;

-- A exceção pessoal ganha ao perfil; sem exceção, vale o perfil.
create function rls.has_permission(p_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select rls.has_mfa() and coalesce(
    (select o.granted
       from public.staff_permission_overrides o
       join public.staff_members s on s.id = o.staff_id
      where s.user_id = auth.uid() and s.is_active and o.permission_code = p_code),
    exists (
      select 1
        from public.staff_members s
        join public.role_permissions rp on rp.role_id = s.role_id
       where s.user_id = auth.uid() and s.is_active and rp.permission_code = p_code
    ),
    false
  );
$$;

revoke all on all functions in schema rls from public, anon;
grant execute on all functions in schema rls to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Dados de referência
-- -----------------------------------------------------------------------------
insert into public.permissions (code, description) values
  ('agenda.view_all',      'Ver a agenda de todos os profissionais'),
  ('agenda.view_own',      'Ver a própria agenda'),
  ('agenda.manage',        'Criar, alterar e cancelar marcações de todos'),
  ('agenda.manage_own',    'Criar, alterar e cancelar as próprias marcações'),
  ('agenda.outside_hours', 'Marcar fora do horário de trabalho do profissional'),
  ('clients.view',         'Ver fichas de clientes (dados administrativos, nunca clínicos)'),
  ('clients.manage',       'Criar e editar fichas de clientes'),
  ('catalog.manage',       'Gerir serviços, salas e encerramentos da clínica'),
  ('staff.manage',         'Gerir equipa, perfis, permissões, horários e ausências'),
  ('reports.operational',  'Ver relatórios de ocupação e faltas'),
  ('reports.billing',      'Ver relatórios de faturação'),
  ('clinical.access',      'Aceder às fichas clínicas dos utentes que acompanha'),
  ('audit.view',           'Ver o registo de auditoria');

insert into public.roles (id, name, is_system) values
  ('admin',              'Administrador',        true),
  ('reception',          'Receção',              true),
  ('clinician',          'Profissional de saúde', true),
  ('pilates_instructor', 'Instrutor de Pilates', true);

-- Administrador: tudo.
insert into public.role_permissions (role_id, permission_code)
select 'admin', code from public.permissions;

-- Receção: agenda e clientes de todos; relatórios operacionais; nada clínico nem de faturação.
insert into public.role_permissions (role_id, permission_code) values
  ('reception', 'agenda.view_all'),
  ('reception', 'agenda.manage'),
  ('reception', 'agenda.outside_hours'),
  ('reception', 'clients.view'),
  ('reception', 'clients.manage'),
  ('reception', 'reports.operational');

-- Profissional: a própria agenda (ver a dos colegas só se o administrador der),
-- clientes (dados administrativos) e acesso clínico aos utentes que acompanha.
insert into public.role_permissions (role_id, permission_code) values
  ('clinician', 'agenda.view_own'),
  ('clinician', 'agenda.manage_own'),
  ('clinician', 'clients.view'),
  ('clinician', 'clinical.access');

-- Instrutor de Pilates: a própria agenda e os clientes.
insert into public.role_permissions (role_id, permission_code) values
  ('pilates_instructor', 'agenda.view_own'),
  ('pilates_instructor', 'agenda.manage_own'),
  ('pilates_instructor', 'clients.view');

-- -----------------------------------------------------------------------------
-- Regras de acesso (RLS)
-- -----------------------------------------------------------------------------
alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.staff_members enable row level security;
alter table public.staff_permission_overrides enable row level security;

create policy roles_select on public.roles
  for select to authenticated using (rls.is_staff());
create policy roles_write on public.roles
  for all to authenticated
  using (rls.has_permission('staff.manage'))
  with check (rls.has_permission('staff.manage'));

create policy permissions_select on public.permissions
  for select to authenticated using (rls.is_staff());

create policy role_permissions_select on public.role_permissions
  for select to authenticated using (rls.is_staff());
create policy role_permissions_write on public.role_permissions
  for all to authenticated
  using (rls.has_permission('staff.manage'))
  with check (rls.has_permission('staff.manage'));

-- Cada pessoa vê sempre a própria linha (mesmo antes de ativar o 2.º fator,
-- para a app saber que é da equipa); o resto da equipa só com 2.º fator.
create policy staff_select on public.staff_members
  for select to authenticated
  using (user_id = auth.uid() or rls.is_staff());
create policy staff_insert on public.staff_members
  for insert to authenticated
  with check (rls.has_permission('staff.manage'));
create policy staff_update on public.staff_members
  for update to authenticated
  using (rls.has_permission('staff.manage'))
  with check (rls.has_permission('staff.manage'));

create policy overrides_select on public.staff_permission_overrides
  for select to authenticated
  using (rls.has_permission('staff.manage') or staff_id = rls.current_staff_id());
create policy overrides_write on public.staff_permission_overrides
  for all to authenticated
  using (rls.has_permission('staff.manage'))
  with check (rls.has_permission('staff.manage'));

-- Auditoria
-- Tabelas sem coluna `id` (chave composta) passam a registar a chave primária
-- como identificador do registo (ex.: "reception,agenda.manage").
create or replace function audit.record_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row       jsonb;
  v_record_id text;
  v_changed   text[];
begin
  v_row := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_record_id := v_row ->> 'id';

  if v_record_id is null then
    select string_agg(v_row ->> a.attname, ',' order by array_position(i.indkey, a.attnum))
      into v_record_id
      from pg_catalog.pg_index i
      join pg_catalog.pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey)
     where i.indrelid = tg_relid and i.indisprimary;
  end if;

  if tg_op = 'UPDATE' then
    select array_agg(n.key order by n.key)
      into v_changed
      from jsonb_each(to_jsonb(new)) as n
      join jsonb_each(to_jsonb(old)) as o using (key)
     where n.value is distinct from o.value;
    if v_changed is null then
      return null;
    end if;
  end if;

  insert into audit.log (actor_id, actor_role, action, table_schema, table_name, record_id, changed_columns)
  values (auth.uid(), coalesce(auth.jwt() ->> 'role', session_user), tg_op,
          tg_table_schema, tg_table_name, v_record_id, v_changed);
  return null;
end;
$$;
revoke all on function audit.record_change() from public, anon, authenticated;

select audit.track('public.staff_members');
select audit.track('public.role_permissions');
select audit.track('public.staff_permission_overrides');

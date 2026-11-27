-- =============================================================================
-- Fase 3A — Pilates (base de dados)
--
-- Regras (Rodrigo, docs/PLANO.md):
--   * Turmas com horário fixo semanal (class_templates) → aulas (class_sessions),
--     geradas em hora de Lisboa e com ocupação do estúdio e do instrutor.
--   * Lugares fixos (class_memberships, mensalidade 1×/2× por semana): o aluno
--     fica inscrito em todas as aulas da turma.
--   * Desmarcar com mais de 24 h → reposição válida 1 mês (credit_ledger, só de
--     acrescentar). Menos de 24 h ou falta → perde a aula.
--   * Aula experimental gratuita (uma por cliente). Aulas avulsas marcadas pela equipa.
--   * Lista de espera: vaga de UMA aula → 1.º da lista tem 2 h (perto da aula,
--     avisam-se todos e fica quem aceitar primeiro); lugar FIXO livre → 24 h.
--   * Mensalidade igual todos os meses (4 ou 8 aulas); no fim do ano conta-se o
--     que houve a mais (meses com 5 semanas) e o cliente paga a diferença.
--   * Pagamentos registados pela receção (manual_payments, só de acrescentar;
--     correções = anular com motivo). A fatura continua no programa certificado.
-- Nada de dados de saúde nestas tabelas.
-- =============================================================================

insert into public.permissions (code, description) values
  ('pilates.manage',     'Gerir o Pilates: turmas, lugares fixos, mensalidades, aulas e reposições'),
  ('pilates.attendance', 'Ver as aulas de Pilates, inscrever alunos e marcar presenças'),
  ('payments.manage',    'Registar e anular pagamentos recebidos na receção');

insert into public.role_permissions (role_id, permission_code) values
  ('admin', 'pilates.manage'),
  ('admin', 'pilates.attendance'),
  ('admin', 'payments.manage'),
  ('reception', 'pilates.manage'),
  ('reception', 'pilates.attendance'),
  ('reception', 'payments.manage'),
  ('pilates_instructor', 'pilates.attendance');

-- Erro com pista (hint) para a app traduzir.
create function private.pilates_error(p_hint text, p_message text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception '%', p_message using errcode = 'check_violation', hint = p_hint;
end;
$$;

create function private.require_permission(p_perm text)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if auth.role() = 'service_role' then
    return;
  end if;
  if not rls.has_permission(p_perm) then
    raise exception 'Sem permissão.' using errcode = 'insufficient_privilege', hint = 'no_permission';
  end if;
end;
$$;

create function private.lisbon_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'Europe/Lisbon')::date;
$$;

-- -----------------------------------------------------------------------------
-- Regras editáveis (uma linha)
-- -----------------------------------------------------------------------------
create table public.pilates_settings (
  id                            boolean primary key default true check (id),
  cancel_notice_hours           smallint not null default 24 check (cancel_notice_hours between 0 and 168),
  makeup_valid_months           smallint not null default 1 check (makeup_valid_months between 1 and 12),
  waitlist_session_offer_minutes smallint not null default 120 check (waitlist_session_offer_minutes between 15 and 1440),
  waitlist_spot_offer_hours     smallint not null default 24 check (waitlist_spot_offer_hours between 1 and 168),
  weeks_ahead                   smallint not null default 8 check (weeks_ahead between 1 and 26),
  weeks_per_month               smallint not null default 4 check (weeks_per_month between 1 and 5),
  updated_at                    timestamptz not null default now()
);
comment on table public.pilates_settings is
  'Regras do Pilates: aviso para reposição (24 h), validade da reposição (1 mês), prazos da lista de espera, '
  'semanas geradas à frente e aulas incluídas por mês na mensalidade (4 por cada vez por semana).';
insert into public.pilates_settings default values;

create trigger pilates_settings_updated_at
  before update on public.pilates_settings
  for each row execute function private.set_updated_at();

alter table public.pilates_settings enable row level security;
create policy pilates_settings_select on public.pilates_settings
  for select to authenticated using (rls.is_staff());
-- As regras (24 h, prazos) são decisões da clínica: quem gere o catálogo (administrador).
create policy pilates_settings_update on public.pilates_settings
  for update to authenticated
  using (rls.has_permission('catalog.manage'))
  with check (rls.has_permission('catalog.manage'));
select audit.track('public.pilates_settings');

-- -----------------------------------------------------------------------------
-- Turmas (horário fixo semanal)
-- -----------------------------------------------------------------------------
create table public.class_templates (
  id                uuid primary key default gen_random_uuid(),
  name              text not null check (length(btrim(name)) between 2 and 80),
  service_id        uuid not null references public.services (id),
  staff_id          uuid not null references public.staff_members (id),
  resource_id       uuid not null references public.resources (id),
  weekday           smallint not null check (weekday between 1 and 7),
  start_time        time not null,
  duration_min      smallint not null check (duration_min between 15 and 240),
  capacity          smallint not null check (capacity between 1 and 50),
  opens_days_before smallint check (opens_days_before between 0 and 60),
  starts_on         date not null default (now() at time zone 'Europe/Lisbon')::date,
  ends_on           date,
  is_active         boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (ends_on is null or ends_on >= starts_on)
);
comment on column public.class_templates.opens_days_before is
  'Inscrições online abrem X dias antes da aula (null = sempre abertas).';

create trigger class_templates_updated_at
  before update on public.class_templates
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Aulas
-- -----------------------------------------------------------------------------
create type public.class_session_status as enum ('scheduled', 'cancelled');

create table public.class_sessions (
  id               uuid primary key default gen_random_uuid(),
  template_id      uuid references public.class_templates (id),
  service_id       uuid not null references public.services (id),
  staff_id         uuid not null references public.staff_members (id),
  resource_id      uuid not null references public.resources (id),
  starts_at        timestamptz not null,
  ends_at          timestamptz not null,
  capacity         smallint not null check (capacity between 1 and 50),
  bookings_open_at timestamptz,
  status           public.class_session_status not null default 'scheduled',
  cancel_reason    text check (length(cancel_reason) <= 200),
  cancelled_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (ends_at > starts_at),
  check (ends_at - starts_at <= interval '4 hours'),
  unique (template_id, starts_at)
);
create index class_sessions_time_idx on public.class_sessions (starts_at);

create trigger class_sessions_updated_at
  before update on public.class_sessions
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Lugares fixos
-- -----------------------------------------------------------------------------
create table public.class_memberships (
  id          uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.class_templates (id),
  client_id   uuid not null references public.clients (id),
  starts_on   date not null,
  ends_on     date,
  created_by  uuid references public.staff_members (id) default rls.current_staff_id(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (ends_on is null or ends_on >= starts_on),
  constraint class_memberships_no_overlap
    exclude using gist (template_id with =, client_id with =, daterange(starts_on, ends_on, '[]') with &&)
);
create index class_memberships_client_idx on public.class_memberships (client_id);

create trigger class_memberships_updated_at
  before update on public.class_memberships
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Inscrições nas aulas
-- -----------------------------------------------------------------------------
create type public.enrollment_kind as enum ('fixed', 'single', 'makeup', 'trial');
create type public.enrollment_status as enum (
  'booked',             -- inscrito
  'attended',           -- veio
  'no_show',            -- faltou
  'cancelled_on_time',  -- desmarcou a tempo (dá reposição)
  'cancelled_late',     -- desmarcou tarde (perde a aula)
  'withdrawn',          -- deixou o lugar fixo
  'session_cancelled'   -- a clínica cancelou a aula
);

create function private.enrollment_active(s public.enrollment_status)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select s in ('booked', 'attended', 'no_show');
$$;

create table public.class_enrollments (
  id              uuid primary key default gen_random_uuid(),
  session_id      uuid not null references public.class_sessions (id),
  client_id       uuid not null references public.clients (id),
  kind            public.enrollment_kind not null,
  status          public.enrollment_status not null default 'booked',
  source          public.appointment_source not null default 'staff',
  membership_id   uuid references public.class_memberships (id),
  credit_grant_id bigint,
  cancelled_at    timestamptz,
  created_by      uuid references public.staff_members (id) default rls.current_staff_id(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check ((kind = 'fixed') = (membership_id is not null))
);
create unique index class_enrollments_one_active
  on public.class_enrollments (session_id, client_id)
  where status in ('booked', 'attended', 'no_show');
create unique index class_enrollments_one_trial
  on public.class_enrollments (client_id)
  where kind = 'trial' and status not in ('cancelled_on_time', 'cancelled_late', 'session_cancelled', 'withdrawn');
create index class_enrollments_client_idx on public.class_enrollments (client_id);
create index class_enrollments_membership_idx on public.class_enrollments (membership_id);

create trigger class_enrollments_updated_at
  before update on public.class_enrollments
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Reposições (livro-razão só de acrescentar)
--   grant  = +1 reposição (com validade)
--   use    = gasta uma reposição (aponta para o grant)
--   return = devolve-a (desmarcou a reposição a tempo / aula cancelada)
--   void   = anulada pela equipa (com nota)
-- -----------------------------------------------------------------------------
create table public.credit_ledger (
  id            bigint generated always as identity primary key,
  client_id     uuid not null references public.clients (id),
  entry         text not null check (entry in ('grant', 'use', 'return', 'void')),
  grant_id      bigint references public.credit_ledger (id),
  enrollment_id uuid references public.class_enrollments (id),
  expires_at    timestamptz,
  note          text check (length(note) <= 200),
  created_by    uuid references public.staff_members (id) default rls.current_staff_id(),
  created_at    timestamptz not null default now(),
  check ((entry = 'grant') = (grant_id is null)),
  check (entry <> 'grant' or expires_at is not null)
);
create index credit_ledger_client_idx on public.credit_ledger (client_id);
create index credit_ledger_grant_idx on public.credit_ledger (grant_id);

alter table public.class_enrollments
  add constraint class_enrollments_credit_fk
  foreign key (credit_grant_id) references public.credit_ledger (id);

create function private.append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Registo só de acrescentar: não se altera nem se apaga.'
    using errcode = 'check_violation', hint = 'append_only';
end;
$$;

create trigger credit_ledger_append_only
  before update or delete on public.credit_ledger
  for each row execute function private.append_only();

-- Reposição ainda por usar?
create function private.grant_open(p_grant bigint)
returns boolean
language sql
stable
set search_path = ''
as $$
  select not exists (select 1 from public.credit_ledger v where v.grant_id = p_grant and v.entry = 'void')
     and (select count(*) filter (where entry = 'use') - count(*) filter (where entry = 'return')
            from public.credit_ledger u where u.grant_id = p_grant) = 0;
$$;

-- Reposição que serve para uma aula a esta hora (a que expira primeiro).
create function private.next_makeup_grant(p_client uuid, p_at timestamptz)
returns bigint
language sql
stable
set search_path = ''
as $$
  select g.id
    from public.credit_ledger g
   where g.client_id = p_client and g.entry = 'grant'
     and g.expires_at > now() and g.expires_at >= p_at
     and private.grant_open(g.id)
   order by g.expires_at, g.id
   limit 1;
$$;

-- -----------------------------------------------------------------------------
-- Lista de espera
-- -----------------------------------------------------------------------------
create type public.waitlist_status as enum ('waiting', 'offered', 'accepted', 'declined', 'expired', 'cancelled');

create table public.waitlist_entries (
  id               uuid primary key default gen_random_uuid(),
  client_id        uuid not null references public.clients (id),
  session_id       uuid references public.class_sessions (id),
  template_id      uuid references public.class_templates (id),
  status           public.waitlist_status not null default 'waiting',
  offered_at       timestamptz,
  offer_expires_at timestamptz,
  resolved_at      timestamptz,
  created_by       uuid references public.staff_members (id) default rls.current_staff_id(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (num_nonnulls(session_id, template_id) = 1)
);
create unique index waitlist_one_session on public.waitlist_entries (client_id, session_id)
  where session_id is not null and status in ('waiting', 'offered');
create unique index waitlist_one_template on public.waitlist_entries (client_id, template_id)
  where template_id is not null and status in ('waiting', 'offered');

create trigger waitlist_entries_updated_at
  before update on public.waitlist_entries
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Mensalidades e pagamentos registados na receção
-- -----------------------------------------------------------------------------
create table public.pilates_plans (
  id                  uuid primary key default gen_random_uuid(),
  client_id           uuid not null references public.clients (id),
  classes_per_week    smallint not null check (classes_per_week between 1 and 5),
  monthly_price_cents integer not null check (monthly_price_cents >= 0),
  starts_on           date not null,
  ends_on             date,
  note                text check (length(note) <= 200),
  created_by          uuid references public.staff_members (id) default rls.current_staff_id(),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  check (ends_on is null or ends_on >= starts_on),
  constraint pilates_plans_no_overlap
    exclude using gist (client_id with =, daterange(starts_on, ends_on, '[]') with &&)
);
comment on table public.pilates_plans is
  'Mensalidade de Pilates: X vezes por semana, preço fixo por mês. O acerto anual compara as aulas '
  'que houve com as incluídas (X × semanas_por_mês × meses).';

create trigger pilates_plans_updated_at
  before update on public.pilates_plans
  for each row execute function private.set_updated_at();

create type public.payment_method as enum ('cash', 'mbway', 'card', 'transfer', 'other');
create type public.payment_kind as enum ('pilates_monthly', 'pilates_single', 'pilates_adjustment', 'other');

create table public.manual_payments (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid not null references public.clients (id),
  kind          public.payment_kind not null,
  plan_id       uuid references public.pilates_plans (id),
  period_month  date check (period_month = date_trunc('month', period_month)::date),
  enrollment_id uuid references public.class_enrollments (id),
  amount_cents  integer not null check (amount_cents > 0),
  method        public.payment_method not null,
  paid_on       date not null default (now() at time zone 'Europe/Lisbon')::date,
  note          text check (length(note) <= 200),
  created_by    uuid references public.staff_members (id) default rls.current_staff_id(),
  created_at    timestamptz not null default now(),
  voided_at     timestamptz,
  voided_by     uuid references public.staff_members (id),
  void_reason   text check (length(void_reason) <= 200),
  check (kind <> 'pilates_monthly' or (plan_id is not null and period_month is not null)),
  check ((voided_at is null) = (void_reason is null))
);
comment on table public.manual_payments is
  'Pagamentos recebidos na receção (dinheiro, MB WAY, multibanco…). Só se acrescentam; '
  'correções = anular com motivo. A fatura é emitida no programa certificado.';
create index manual_payments_client_idx on public.manual_payments (client_id, paid_on desc);
create unique index manual_payments_one_month
  on public.manual_payments (plan_id, period_month)
  where kind = 'pilates_monthly' and voided_at is null;

-- Só se pode anular (uma vez); o resto nunca muda.
create function private.payment_only_void()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Pagamentos não se apagam: anula-se com motivo.' using errcode = 'check_violation', hint = 'append_only';
  end if;
  if old.voided_at is not null
     or (to_jsonb(new) - array['voided_at', 'voided_by', 'void_reason'])
        is distinct from (to_jsonb(old) - array['voided_at', 'voided_by', 'void_reason']) then
    raise exception 'Pagamentos não se alteram: anula-se com motivo e regista-se de novo.'
      using errcode = 'check_violation', hint = 'append_only';
  end if;
  return new;
end;
$$;
create trigger manual_payments_only_void
  before update or delete on public.manual_payments
  for each row execute function private.payment_only_void();

-- =============================================================================
-- Validações e ocupação
-- =============================================================================

-- Turma: o instrutor faz o serviço, a sala existe e aguenta a lotação.
-- Mudar dia/hora/duração/sala/serviço só sem inscrições futuras (cria-se outra turma).
create function private.validate_class_template()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room public.resources%rowtype;
begin
  select * into v_room from public.resources where id = new.resource_id;
  if not coalesce(v_room.is_active, false) then
    perform private.pilates_error('room_inactive', 'Sala inativa.');
  end if;
  if new.capacity > v_room.capacity then
    perform private.pilates_error('capacity_over_room',
      format('A sala %s só leva %s pessoas.', v_room.name, v_room.capacity));
  end if;
  if not exists (select 1 from public.staff_services
                  where staff_id = new.staff_id and service_id = new.service_id) then
    perform private.pilates_error('staff_service', 'Este profissional não faz este serviço.');
  end if;

  if tg_op = 'UPDATE' then
    if new.capacity < old.capacity and new.capacity < (
         select count(*) from public.class_memberships m
          where m.template_id = new.id
            and (m.ends_on is null or m.ends_on >= private.lisbon_today())) then
      perform private.pilates_error('capacity_below_members',
        'A turma tem mais alunos fixos do que essa lotação.');
    end if;
    if (new.ends_on is distinct from old.ends_on and new.ends_on is not null)
       or (old.is_active and not new.is_active) then
      if exists (select 1 from public.class_memberships m
                  where m.template_id = new.id
                    and (m.ends_on is null
                         or m.ends_on > case when new.is_active then new.ends_on else private.lisbon_today() end)) then
        perform private.pilates_error('has_members',
          'Esta turma ainda tem alunos fixos depois dessa data: termina primeiro os lugares fixos.');
      end if;
    end if;
    if (new.weekday, new.start_time, new.duration_min, new.resource_id, new.service_id)
       is distinct from (old.weekday, old.start_time, old.duration_min, old.resource_id, old.service_id) then
      if exists (select 1 from public.class_enrollments e
                   join public.class_sessions s on s.id = e.session_id
                  where s.template_id = new.id and s.starts_at > now()
                    and private.enrollment_active(e.status))
         or exists (select 1 from public.class_memberships m
                     where m.template_id = new.id
                       and (m.ends_on is null or m.ends_on >= private.lisbon_today())) then
        perform private.pilates_error('template_has_bookings',
          'Esta turma já tem alunos: para mudar o dia, a hora ou a sala, cria uma turma nova.');
      end if;
    end if;
  end if;
  return new;
end;
$$;

create trigger class_templates_validate
  before insert or update on public.class_templates
  for each row execute function private.validate_class_template();

-- Aula: dia aberto, sala com lotação, instrutor que faz o serviço; nunca abaixo dos inscritos.
create function private.validate_class_session()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room   public.resources%rowtype;
  v_booked integer;
begin
  if new.status = 'cancelled' then
    new.cancelled_at := coalesce(new.cancelled_at, now());
    return new;
  end if;
  select * into v_room from public.resources where id = new.resource_id;
  if new.capacity > v_room.capacity then
    perform private.pilates_error('capacity_over_room',
      format('A sala %s só leva %s pessoas.', v_room.name, v_room.capacity));
  end if;
  if tg_op = 'UPDATE' then
    select count(*) into v_booked from public.class_enrollments
     where session_id = new.id and private.enrollment_active(status);
    if new.capacity < v_booked then
      perform private.pilates_error('capacity_below_enrolled',
        format('Já há %s inscritos nesta aula.', v_booked));
    end if;
    if (new.starts_at, new.ends_at, new.staff_id, new.resource_id)
       is not distinct from (old.starts_at, old.ends_at, old.staff_id, old.resource_id)
       and old.status = 'scheduled' then
      return new;
    end if;
  end if;
  if not exists (select 1 from public.staff_services
                  where staff_id = new.staff_id and service_id = new.service_id) then
    perform private.pilates_error('staff_service', 'Este profissional não faz este serviço.');
  end if;
  if exists (select 1 from public.clinic_closures
              where day = (new.starts_at at time zone 'Europe/Lisbon')::date) then
    perform private.pilates_error('clinic_closed', 'A clínica está fechada nesse dia.');
  end if;
  return new;
end;
$$;

create trigger class_sessions_validate
  before insert or update on public.class_sessions
  for each row execute function private.validate_class_session();

-- Ocupação: o instrutor (1 de cada vez) e o estúdio inteiro (bloqueado durante a aula).
create function private.sync_class_session_occupancy()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE'
     and (new.starts_at, new.ends_at, new.staff_id, new.resource_id, new.status)
         is not distinct from (old.starts_at, old.ends_at, old.staff_id, old.resource_id, old.status) then
    return null;
  end if;

  delete from public.occupancy
   where source_type = 'class_session' and source_id = coalesce(new.id, old.id);

  if tg_op = 'DELETE' or new.status <> 'scheduled' then
    return null;
  end if;

  insert into public.occupancy (source_type, source_id, staff_id, period)
  values ('class_session', new.id, new.staff_id, tstzrange(new.starts_at, new.ends_at, '[)'));
  insert into public.occupancy (source_type, source_id, resource_id, period, blocks_all)
  values ('class_session', new.id, new.resource_id, tstzrange(new.starts_at, new.ends_at, '[)'), true);
  return null;
end;
$$;

create trigger class_sessions_sync_occupancy
  after insert or update or delete on public.class_sessions
  for each row execute function private.sync_class_session_occupancy();

-- Lotação da aula (com bloqueio: pedidos em simultâneo esperam uns pelos outros).
create function private.check_enrollment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_s      public.class_sessions%rowtype;
  v_booked integer;
begin
  if not private.enrollment_active(new.status) then
    new.cancelled_at := coalesce(new.cancelled_at, now());
    return new;
  end if;
  if tg_op = 'UPDATE' and private.enrollment_active(old.status) then
    return new;
  end if;
  if not exists (select 1 from public.clients where id = new.client_id and is_active) then
    perform private.pilates_error('client_inactive', 'Ficha de cliente inativa.');
  end if;
  select * into v_s from public.class_sessions where id = new.session_id for update;
  if v_s.status <> 'scheduled' then
    perform private.pilates_error('session_cancelled', 'Esta aula foi cancelada.');
  end if;
  select count(*) into v_booked from public.class_enrollments
   where session_id = new.session_id and id <> new.id and private.enrollment_active(status);
  if v_booked >= v_s.capacity then
    perform private.pilates_error('class_full',
      format('Aula cheia (%s).', to_char(v_s.starts_at at time zone 'Europe/Lisbon', 'DD/MM HH24:MI')));
  end if;
  return new;
end;
$$;

create trigger class_enrollments_check
  before insert or update on public.class_enrollments
  for each row execute function private.check_enrollment();

-- Lugares fixos: não passar a lotação da turma; inscrever nas aulas futuras.
create function private.check_membership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t     public.class_templates%rowtype;
  v_count integer;
begin
  select * into v_t from public.class_templates where id = new.template_id for update;
  if tg_op = 'INSERT' and not v_t.is_active then
    perform private.pilates_error('template_inactive', 'Esta turma já não está ativa.');
  end if;
  if tg_op = 'INSERT' and not exists (select 1 from public.clients where id = new.client_id and is_active) then
    perform private.pilates_error('client_inactive', 'Ficha de cliente inativa.');
  end if;
  select count(*) into v_count from public.class_memberships m
   where m.template_id = new.template_id and m.id <> new.id
     and daterange(m.starts_on, m.ends_on, '[]') && daterange(new.starts_on, new.ends_on, '[]');
  if v_count >= v_t.capacity then
    perform private.pilates_error('class_full', 'A turma já tem todos os lugares fixos ocupados.');
  end if;
  return new;
end;
$$;

create trigger class_memberships_check
  before insert or update of starts_on, ends_on, template_id on public.class_memberships
  for each row execute function private.check_membership();

-- =============================================================================
-- Lista de espera
-- =============================================================================

-- Vaga numa aula: oferecer aos primeiros da lista (perto da aula: a todos).
create function private.waitlist_refresh_session(p_session uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_s       public.class_sessions%rowtype;
  v_free    integer;
  v_pending integer;
  v_window  interval;
begin
  select * into v_s from public.class_sessions where id = p_session;
  if v_s.id is null then return; end if;

  update public.waitlist_entries
     set status = 'expired', resolved_at = now()
   where session_id = p_session and status = 'offered' and offer_expires_at <= now();

  if v_s.status <> 'scheduled' or v_s.starts_at <= now() then
    update public.waitlist_entries
       set status = 'expired', resolved_at = now()
     where session_id = p_session and status in ('waiting', 'offered');
    return;
  end if;

  select v_s.capacity - count(*) into v_free from public.class_enrollments
   where session_id = p_session and private.enrollment_active(status);
  if v_free <= 0 then return; end if;

  select make_interval(mins => waitlist_session_offer_minutes) into v_window from public.pilates_settings;

  if v_s.starts_at - now() <= v_window then
    -- Última hora: avisa todos; fica quem aceitar primeiro.
    update public.waitlist_entries
       set status = 'offered', offered_at = now(), offer_expires_at = v_s.starts_at
     where session_id = p_session and status = 'waiting';
  else
    select count(*) into v_pending from public.waitlist_entries
     where session_id = p_session and status = 'offered';
    update public.waitlist_entries w
       set status = 'offered', offered_at = now(),
           offer_expires_at = least(now() + v_window, v_s.starts_at)
     where w.id in (select id from public.waitlist_entries
                     where session_id = p_session and status = 'waiting'
                     order by created_at, id
                     limit greatest(v_free - v_pending, 0));
  end if;
end;
$$;

-- Primeiro dia (a partir de hoje) em que a turma tem um lugar fixo livre.
create function private.first_free_day(p_template uuid)
returns date
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_day  date := private.lisbon_today();
  v_cap  smallint;
  v_n    integer;
  v_next date;
begin
  select capacity into v_cap from public.class_templates where id = p_template;
  loop
    select count(*) into v_n from public.class_memberships
     where template_id = p_template
       and daterange(starts_on, ends_on, '[]') && daterange(v_day, null, '[]');
    exit when v_n < v_cap;
    select min(ends_on) + 1 into v_next from public.class_memberships
     where template_id = p_template and ends_on >= v_day;
    if v_next is null then
      return null;
    end if;
    v_day := v_next;
  end loop;
  return v_day;
end;
$$;

-- Lugar fixo livre numa turma: oferecer ao 1.º da lista (24 h).
create function private.waitlist_refresh_template(p_template uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t       public.class_templates%rowtype;
  v_free    integer;
  v_pending integer;
  v_window  interval;
begin
  select * into v_t from public.class_templates where id = p_template;
  if v_t.id is null then return; end if;

  update public.waitlist_entries
     set status = 'expired', resolved_at = now()
   where template_id = p_template and status = 'offered' and offer_expires_at <= now();

  if not v_t.is_active or (v_t.ends_on is not null and v_t.ends_on < private.lisbon_today()) then
    update public.waitlist_entries
       set status = 'expired', resolved_at = now()
     where template_id = p_template and status in ('waiting', 'offered');
    return;
  end if;

  -- Lugares sem fim marcado; os que já têm último dia ficam livres a seguir (first_free_day).
  select v_t.capacity - count(*) into v_free from public.class_memberships
   where template_id = p_template and ends_on is null;
  select count(*) into v_pending from public.waitlist_entries
   where template_id = p_template and status = 'offered';
  if v_free - v_pending <= 0 then return; end if;

  select make_interval(hours => waitlist_spot_offer_hours) into v_window from public.pilates_settings;
  update public.waitlist_entries w
     set status = 'offered', offered_at = now(), offer_expires_at = now() + v_window
   where w.id in (select id from public.waitlist_entries
                   where template_id = p_template and status = 'waiting'
                   order by created_at, id
                   limit v_free - v_pending);
end;
$$;

-- Vaga libertada numa aula → lista de espera.
create function private.after_enrollment_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.enrollment_active(old.status) and not private.enrollment_active(new.status) then
    perform private.waitlist_refresh_session(new.session_id);
  end if;
  return null;
end;
$$;

create trigger class_enrollments_after_change
  after update of status on public.class_enrollments
  for each row execute function private.after_enrollment_change();

-- =============================================================================
-- Inscrever / desmarcar (usado pela equipa e pelo portal)
-- =============================================================================

-- Inscreve os alunos fixos numa aula (os que estão inscritos noutro tipo ficam como estão).
create function private.enroll_members(p_session uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_s public.class_sessions%rowtype;
begin
  select * into v_s from public.class_sessions where id = p_session;
  if v_s.template_id is null or v_s.status <> 'scheduled' or v_s.starts_at <= now() then
    return;
  end if;
  insert into public.class_enrollments (session_id, client_id, kind, membership_id, created_by)
  select v_s.id, m.client_id, 'fixed', m.id, null
    from public.class_memberships m
   where m.template_id = v_s.template_id
     and m.starts_on <= (v_s.starts_at at time zone 'Europe/Lisbon')::date
     and (m.ends_on is null or m.ends_on >= (v_s.starts_at at time zone 'Europe/Lisbon')::date)
     and not exists (select 1 from public.class_enrollments e
                      where e.session_id = v_s.id and e.client_id = m.client_id
                        and (private.enrollment_active(e.status) or e.membership_id = m.id))
   order by m.created_at;
end;
$$;

create function private.enroll(p_session uuid, p_client uuid, p_kind public.enrollment_kind,
                               p_source public.appointment_source)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_s     public.class_sessions%rowtype;
  v_grant bigint;
  v_id    uuid;
begin
  select * into v_s from public.class_sessions where id = p_session;
  if v_s.id is null then
    perform private.pilates_error('not_found', 'Aula não encontrada.');
  end if;
  if p_kind = 'fixed' then
    perform private.pilates_error('use_membership', 'Os lugares fixos marcam-se na turma.');
  end if;
  if exists (select 1 from public.class_enrollments
              where session_id = p_session and client_id = p_client
                and private.enrollment_active(status)) then
    perform private.pilates_error('already_enrolled', 'Já está inscrito nesta aula.');
  end if;
  if p_kind = 'trial' and exists (
       select 1 from public.class_enrollments
        where client_id = p_client and kind = 'trial'
          and status not in ('cancelled_on_time', 'cancelled_late', 'session_cancelled', 'withdrawn')) then
    perform private.pilates_error('trial_used', 'A aula experimental já foi usada.');
  end if;
  if p_kind = 'trial' and (
       exists (select 1 from public.class_memberships where client_id = p_client)
       or exists (select 1 from public.class_enrollments
                   where client_id = p_client and kind <> 'trial' and private.enrollment_active(status))) then
    perform private.pilates_error('trial_used', 'A aula experimental é para quem ainda não faz Pilates.');
  end if;
  if p_kind = 'makeup' then
    v_grant := private.next_makeup_grant(p_client, v_s.starts_at);
    if v_grant is null then
      perform private.pilates_error('no_credit', 'Sem reposições disponíveis para esta data.');
    end if;
  end if;

  insert into public.class_enrollments (session_id, client_id, kind, source, credit_grant_id)
  values (p_session, p_client, p_kind, p_source, v_grant)
  returning id into v_id;

  if v_grant is not null then
    insert into public.credit_ledger (client_id, entry, grant_id, enrollment_id)
    values (p_client, 'use', v_grant, v_id);
  end if;

  -- Saiu da lista de espera desta aula (se lá estava).
  update public.waitlist_entries
     set status = 'accepted', resolved_at = now()
   where session_id = p_session and client_id = p_client and status in ('waiting', 'offered');
  return v_id;
end;
$$;

-- Desmarcar: a tempo → reposição (ou devolve a reposição usada); tarde → perde.
create function private.cancel_enrollment(p_enrollment uuid, p_force_on_time boolean)
returns public.enrollment_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_e       public.class_enrollments%rowtype;
  v_s       public.class_sessions%rowtype;
  v_set     public.pilates_settings%rowtype;
  v_on_time boolean;
  v_status  public.enrollment_status;
begin
  select * into v_e from public.class_enrollments where id = p_enrollment for update;
  if v_e.id is null then
    perform private.pilates_error('not_found', 'Inscrição não encontrada.');
  end if;
  if v_e.status <> 'booked' then
    perform private.pilates_error('not_cancellable', 'Esta inscrição já não pode ser desmarcada.');
  end if;
  select * into v_s from public.class_sessions where id = v_e.session_id;
  select * into v_set from public.pilates_settings;
  if v_s.starts_at <= now() and not p_force_on_time then
    perform private.pilates_error('already_started', 'A aula já começou.');
  end if;

  v_on_time := p_force_on_time
               or now() <= v_s.starts_at - make_interval(hours => v_set.cancel_notice_hours);
  v_status := case when v_on_time then 'cancelled_on_time' else 'cancelled_late' end;

  update public.class_enrollments set status = v_status where id = v_e.id;

  if v_on_time then
    if v_e.kind in ('fixed', 'single') then
      insert into public.credit_ledger (client_id, entry, enrollment_id, expires_at, note)
      values (v_e.client_id, 'grant', v_e.id,
              v_s.starts_at + make_interval(months => v_set.makeup_valid_months),
              'Desmarcou a tempo');
    elsif v_e.kind = 'makeup' and v_e.credit_grant_id is not null then
      insert into public.credit_ledger (client_id, entry, grant_id, enrollment_id, note)
      values (v_e.client_id, 'return', v_e.credit_grant_id, v_e.id, 'Desmarcou a reposição a tempo');
    end if;
  end if;
  return v_status;
end;
$$;

-- Aceitar uma vaga oferecida.
create function private.waitlist_accept(p_entry uuid, p_source public.appointment_source)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_w    public.waitlist_entries%rowtype;
  v_s    public.class_sessions%rowtype;
  v_kind public.enrollment_kind;
  v_day  date;
begin
  select * into v_w from public.waitlist_entries where id = p_entry for update;
  if v_w.id is null then
    perform private.pilates_error('not_found', 'Pedido não encontrado.');
  end if;
  if v_w.status <> 'offered' and not (p_source = 'staff' and v_w.status = 'waiting') then
    perform private.pilates_error('no_offer', 'Ainda não há vaga para este pedido.');
  end if;
  if v_w.status = 'offered' and v_w.offer_expires_at <= now() then
    update public.waitlist_entries set status = 'expired', resolved_at = now() where id = p_entry;
    perform private.pilates_error('offer_expired', 'O prazo para aceitar esta vaga terminou.');
  end if;

  if v_w.session_id is not null then
    select * into v_s from public.class_sessions where id = v_w.session_id;
    if private.next_makeup_grant(v_w.client_id, v_s.starts_at) is not null then
      v_kind := 'makeup';
    elsif p_source = 'staff' then
      v_kind := 'single';
    else
      perform private.pilates_error('no_credit', 'Sem reposições disponíveis: fala com a receção.');
    end if;
    perform private.enroll(v_w.session_id, v_w.client_id, v_kind, p_source);
  else
    v_day := private.first_free_day(v_w.template_id);
    if v_day is null then
      perform private.pilates_error('class_full', 'A turma já tem todos os lugares fixos ocupados.');
    end if;
    perform private.add_membership(v_w.template_id, v_w.client_id, v_day);
  end if;

  update public.waitlist_entries set status = 'accepted', resolved_at = now() where id = p_entry;
end;
$$;

-- Novo lugar fixo: inscreve nas aulas futuras e sai da lista de espera da turma.
create function private.add_membership(p_template uuid, p_client uuid, p_starts_on date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  r    record;
begin
  insert into public.class_memberships (template_id, client_id, starts_on)
  values (p_template, p_client, p_starts_on)
  returning id into v_id;
  for r in select id from public.class_sessions
            where template_id = p_template and status = 'scheduled' and starts_at > now()
            order by starts_at
  loop
    perform private.enroll_members(r.id);
  end loop;
  update public.waitlist_entries
     set status = 'accepted', resolved_at = now()
   where template_id = p_template and client_id = p_client and status in ('waiting', 'offered');
  return v_id;
end;
$$;

-- Termina um lugar fixo: sai das aulas depois do último dia e liberta o lugar.
create function private.end_membership(p_membership uuid, p_last_day date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_m public.class_memberships%rowtype;
  r   record;
begin
  select * into v_m from public.class_memberships where id = p_membership for update;
  if v_m.id is null then
    perform private.pilates_error('not_found', 'Lugar fixo não encontrado.');
  end if;
  if p_last_day < v_m.starts_on then
    perform private.pilates_error('bad_date', 'O último dia tem de ser depois do início.');
  end if;
  update public.class_memberships set ends_on = p_last_day where id = p_membership;

  for r in
    select e.id, e.session_id from public.class_enrollments e
      join public.class_sessions s on s.id = e.session_id
     where e.membership_id = p_membership and e.status = 'booked'
       and (s.starts_at at time zone 'Europe/Lisbon')::date > p_last_day
  loop
    update public.class_enrollments set status = 'withdrawn' where id = r.id;
  end loop;
  perform private.waitlist_refresh_template(v_m.template_id);
end;
$$;

-- Cancelar uma aula (clínica): os inscritos ficam com reposição (ou recuperam a que usaram).
create function private.cancel_session(p_session uuid, p_reason text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_s   public.class_sessions%rowtype;
  v_set public.pilates_settings%rowtype;
  r     record;
  n     integer := 0;
begin
  select * into v_s from public.class_sessions where id = p_session for update;
  if v_s.id is null then
    perform private.pilates_error('not_found', 'Aula não encontrada.');
  end if;
  if v_s.status = 'cancelled' then
    return 0;
  end if;
  select * into v_set from public.pilates_settings;

  for r in
    select * from public.class_enrollments where session_id = p_session and status = 'booked'
  loop
    update public.class_enrollments set status = 'session_cancelled' where id = r.id;
    if r.kind in ('fixed', 'single') then
      insert into public.credit_ledger (client_id, entry, enrollment_id, expires_at, note)
      values (r.client_id, 'grant', r.id,
              greatest(v_s.starts_at, now()) + make_interval(months => v_set.makeup_valid_months),
              'Aula cancelada pela clínica');
    elsif r.kind = 'makeup' and r.credit_grant_id is not null then
      insert into public.credit_ledger (client_id, entry, grant_id, enrollment_id, note)
      values (r.client_id, 'return', r.credit_grant_id, r.id, 'Aula cancelada pela clínica');
    end if;
    n := n + 1;
  end loop;

  update public.class_sessions
     set status = 'cancelled', cancel_reason = nullif(btrim(coalesce(p_reason, '')), '')
   where id = p_session;
  update public.waitlist_entries
     set status = 'cancelled', resolved_at = now()
   where session_id = p_session and status in ('waiting', 'offered');
  return n;
end;
$$;

-- Gera as aulas das turmas até X semanas à frente (só as que faltam) e inscreve os
-- alunos fixos. Devolve só os problemas (ex.: sala ocupada nesse dia).
create function private.generate_sessions(p_template uuid default null)
returns table (template_id uuid, day date, problem text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  t      public.class_templates%rowtype;
  v_set  public.pilates_settings%rowtype;
  v_day  date;
  v_from timestamptz;
  v_id   uuid;
  v_to   date;
begin
  select * into v_set from public.pilates_settings;
  for t in
    select * from public.class_templates ct
     where ct.is_active and (p_template is null or ct.id = p_template)
  loop
    v_to := private.lisbon_today() + v_set.weeks_ahead * 7;
    if t.ends_on is not null and t.ends_on < v_to then v_to := t.ends_on; end if;
    for v_day in
      select d::date from generate_series(greatest(t.starts_on, private.lisbon_today()), v_to, interval '1 day') d
       where extract(isodow from d) = t.weekday
    loop
      v_from := (v_day + t.start_time) at time zone 'Europe/Lisbon';
      continue when v_from <= now();
      continue when exists (select 1 from public.class_sessions s
                             where s.template_id = t.id and s.starts_at = v_from);
      continue when exists (select 1 from public.clinic_closures c where c.day = v_day);
      begin
        insert into public.class_sessions (template_id, service_id, staff_id, resource_id,
                                           starts_at, ends_at, capacity, bookings_open_at)
        values (t.id, t.service_id, t.staff_id, t.resource_id, v_from,
                v_from + make_interval(mins => t.duration_min), t.capacity,
                case when t.opens_days_before is null then null
                     else ((v_day - t.opens_days_before) + time '00:00') at time zone 'Europe/Lisbon' end)
        returning id into v_id;
        perform private.enroll_members(v_id);
      exception when exclusion_violation or check_violation or unique_violation then
        template_id := t.id; day := v_day; problem := sqlerrm;
        return next;
      end;
    end loop;
  end loop;
end;
$$;

-- Mudar dia/hora/sala de uma turma sem alunos: as aulas futuras vazias refazem-se.
create function private.after_template_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  if (new.weekday, new.start_time, new.duration_min, new.resource_id, new.service_id)
     is distinct from (old.weekday, old.start_time, old.duration_min, old.resource_id, old.service_id) then
    delete from public.class_sessions s
     where s.template_id = new.id and s.starts_at > now()
       and not exists (select 1 from public.class_enrollments e where e.session_id = s.id)
       and not exists (select 1 from public.waitlist_entries w where w.session_id = s.id);
    for r in select id from public.class_sessions
              where template_id = new.id and starts_at > now() and status = 'scheduled'
    loop
      perform private.cancel_session(r.id, 'Turma mudou de horário');
    end loop;
  else
    -- Instrutor e lotação passam para as aulas futuras.
    if new.staff_id <> old.staff_id or new.capacity <> old.capacity then
      update public.class_sessions
         set staff_id = new.staff_id,
             capacity = case when new.capacity <> old.capacity then new.capacity else capacity end
       where template_id = new.id and starts_at > now() and status = 'scheduled';
    end if;
  end if;

  -- Turma terminada/desativada: aulas depois do fim são canceladas.
  if (new.ends_on is not null and new.ends_on is distinct from old.ends_on) or (old.is_active and not new.is_active) then
    for r in select id from public.class_sessions
              where template_id = new.id and status = 'scheduled' and starts_at > now()
                and (not new.is_active or (starts_at at time zone 'Europe/Lisbon')::date > new.ends_on)
    loop
      perform private.cancel_session(r.id, 'Turma terminada');
    end loop;
  end if;
  if new.capacity > old.capacity then
    perform private.waitlist_refresh_template(new.id);
  end if;
  return null;
end;
$$;

create trigger class_templates_after_change
  after update on public.class_templates
  for each row execute function private.after_template_change();

-- Dia fechado (feriado…) → as aulas desse dia são canceladas (os alunos ficam com reposição).
create function private.after_closure_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  for r in select id from public.class_sessions
            where status = 'scheduled'
              and (starts_at at time zone 'Europe/Lisbon')::date = new.day
  loop
    perform private.cancel_session(r.id, left('Clínica fechada: ' || new.reason, 200));
  end loop;
  return null;
end;
$$;

create trigger clinic_closures_cancel_classes
  after insert on public.clinic_closures
  for each row execute function private.after_closure_insert();

-- =============================================================================
-- Funções para a equipa (verificam a permissão; o resto é feito pela base de dados)
-- =============================================================================

create function public.pilates_ensure_sessions()
returns table (template_id uuid, day date, problem text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  if not rls.is_staff() and auth.role() <> 'service_role' then
    raise exception 'Sem permissão.' using errcode = 'insufficient_privilege';
  end if;
  return query select * from private.generate_sessions(null);
  -- Ofertas que expiraram passam ao seguinte.
  for r in select distinct w.session_id from public.waitlist_entries w
            where w.session_id is not null and w.status in ('waiting', 'offered')
  loop
    perform private.waitlist_refresh_session(r.session_id);
  end loop;
  for r in select distinct w.template_id from public.waitlist_entries w
            where w.template_id is not null and w.status in ('waiting', 'offered')
  loop
    perform private.waitlist_refresh_template(r.template_id);
  end loop;
end;
$$;

create function public.pilates_enroll(p_session uuid, p_client uuid, p_kind public.enrollment_kind)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('pilates.attendance');
  return private.enroll(p_session, p_client, p_kind, 'staff');
end;
$$;

create function public.pilates_cancel_enrollment(p_enrollment uuid, p_force_on_time boolean default false)
returns public.enrollment_status
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('pilates.attendance');
  if p_force_on_time then
    perform private.require_permission('pilates.manage');
  end if;
  return private.cancel_enrollment(p_enrollment, p_force_on_time);
end;
$$;

create function public.pilates_set_attendance(p_enrollment uuid, p_status public.enrollment_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_e public.class_enrollments%rowtype;
  v_s public.class_sessions%rowtype;
begin
  perform private.require_permission('pilates.attendance');
  if p_status not in ('booked', 'attended', 'no_show') then
    perform private.pilates_error('bad_status', 'Estado inválido.');
  end if;
  select * into v_e from public.class_enrollments where id = p_enrollment for update;
  if v_e.id is null or not private.enrollment_active(v_e.status) then
    perform private.pilates_error('not_found', 'Inscrição não encontrada.');
  end if;
  select * into v_s from public.class_sessions where id = v_e.session_id;
  if p_status <> 'booked' and v_s.starts_at > now() + interval '1 hour' then
    perform private.pilates_error('too_early', 'A presença marca-se no dia da aula.');
  end if;
  update public.class_enrollments set status = p_status where id = p_enrollment;
end;
$$;

create function public.pilates_cancel_session(p_session uuid, p_reason text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('pilates.manage');
  return private.cancel_session(p_session, p_reason);
end;
$$;

-- Mudar a lotação ou o instrutor de UMA aula.
create function public.pilates_update_session(p_session uuid, p_capacity smallint, p_staff uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('pilates.manage');
  update public.class_sessions
     set capacity = coalesce(p_capacity, capacity), staff_id = coalesce(p_staff, staff_id)
   where id = p_session and status = 'scheduled';
  if not found then
    perform private.pilates_error('not_found', 'Aula não encontrada.');
  end if;
  perform private.waitlist_refresh_session(p_session);
end;
$$;

create function public.pilates_add_membership(p_template uuid, p_client uuid, p_starts_on date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('pilates.manage');
  return private.add_membership(p_template, p_client, p_starts_on);
end;
$$;

create function public.pilates_end_membership(p_membership uuid, p_last_day date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('pilates.manage');
  perform private.end_membership(p_membership, p_last_day);
end;
$$;

-- Lista de espera pela equipa: de uma aula (p_session) ou de um lugar fixo (p_template).
create function public.pilates_waitlist_add(p_client uuid, p_session uuid, p_template uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform private.require_permission('pilates.attendance');
  if num_nonnulls(p_session, p_template) <> 1 then
    perform private.pilates_error('bad_request', 'Escolhe a aula ou a turma.');
  end if;
  insert into public.waitlist_entries (client_id, session_id, template_id)
  values (p_client, p_session, p_template)
  returning id into v_id;
  if p_session is not null then
    perform private.waitlist_refresh_session(p_session);
  else
    perform private.waitlist_refresh_template(p_template);
  end if;
  return v_id;
exception when unique_violation then
  perform private.pilates_error('already_waiting', 'Já está na lista de espera.');
  return null;
end;
$$;

create function public.pilates_waitlist_accept(p_entry uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('pilates.manage');
  perform private.waitlist_accept(p_entry, 'staff');
end;
$$;

create function public.pilates_waitlist_cancel(p_entry uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_w public.waitlist_entries%rowtype;
begin
  perform private.require_permission('pilates.attendance');
  update public.waitlist_entries
     set status = case when status = 'offered' then 'declined'::public.waitlist_status else 'cancelled' end,
         resolved_at = now()
   where id = p_entry and status in ('waiting', 'offered')
  returning * into v_w;
  if v_w.id is null then
    perform private.pilates_error('not_found', 'Pedido não encontrado.');
  end if;
  if v_w.session_id is not null then
    perform private.waitlist_refresh_session(v_w.session_id);
  else
    perform private.waitlist_refresh_template(v_w.template_id);
  end if;
end;
$$;

-- Reposição extra dada pela equipa (ex.: justificação médica) ou anulada.
create function public.pilates_grant_makeup(p_client uuid, p_note text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint;
begin
  perform private.require_permission('pilates.manage');
  if length(btrim(coalesce(p_note, ''))) < 3 then
    perform private.pilates_error('note_required', 'Escreve o motivo.');
  end if;
  insert into public.credit_ledger (client_id, entry, expires_at, note)
  values (p_client, 'grant',
          now() + make_interval(months => (select makeup_valid_months from public.pilates_settings)),
          btrim(p_note))
  returning id into v_id;
  return v_id;
end;
$$;

create function public.pilates_void_makeup(p_grant bigint, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client uuid;
begin
  perform private.require_permission('pilates.manage');
  if length(btrim(coalesce(p_note, ''))) < 3 then
    perform private.pilates_error('note_required', 'Escreve o motivo.');
  end if;
  select client_id into v_client from public.credit_ledger where id = p_grant and entry = 'grant';
  if v_client is null or not private.grant_open(p_grant) then
    perform private.pilates_error('not_found', 'Reposição não encontrada ou já usada.');
  end if;
  insert into public.credit_ledger (client_id, entry, grant_id, note)
  values (v_client, 'void', p_grant, btrim(p_note));
end;
$$;

-- Reposições de um cliente ainda por usar.
create function public.pilates_client_credits(p_client uuid)
returns table (grant_id bigint, expires_at timestamptz, note text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('pilates.attendance');
  return query
    select g.id, g.expires_at, g.note, g.created_at
      from public.credit_ledger g
     where g.client_id = p_client and g.entry = 'grant'
       and g.expires_at > now() and private.grant_open(g.id)
     order by g.expires_at;
end;
$$;

create function public.payment_void(p_payment uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('payments.manage');
  if length(btrim(coalesce(p_reason, ''))) < 3 then
    perform private.pilates_error('note_required', 'Escreve o motivo.');
  end if;
  update public.manual_payments
     set voided_at = now(), voided_by = rls.current_staff_id(), void_reason = btrim(p_reason)
   where id = p_payment and voided_at is null;
  if not found then
    perform private.pilates_error('not_found', 'Pagamento não encontrado ou já anulado.');
  end if;
end;
$$;

-- Mensalidades de um mês: quem pagou e quem falta.
create function public.pilates_monthly_status(p_month date)
returns table (plan_id uuid, client_id uuid, client_name text, classes_per_week smallint,
               monthly_price_cents integer, paid_cents integer, payment_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_first date := date_trunc('month', p_month)::date;
  v_last  date := (date_trunc('month', p_month) + interval '1 month - 1 day')::date;
begin
  perform private.require_permission('payments.manage');
  return query
    select p.id, p.client_id, c.full_name, p.classes_per_week, p.monthly_price_cents,
           mp.amount_cents, mp.id
      from public.pilates_plans p
      join public.clients c on c.id = p.client_id
      left join public.manual_payments mp
        on mp.plan_id = p.id and mp.period_month = v_first
       and mp.kind = 'pilates_monthly' and mp.voided_at is null
     where p.starts_on <= v_last and (p.ends_on is null or p.ends_on >= v_first)
     order by c.full_name;
end;
$$;

-- Acerto anual: aulas que houve (lugares fixos) vs incluídas na mensalidade.
-- Conta, por mês, as aulas fixas do cliente (inscrito, veio, faltou, desmarcou —
-- só não contam as que a clínica cancelou ou depois de deixar o lugar) e compara com
-- vezes_por_semana × semanas_por_mês. Sugestão de valor = aulas a mais × preço por aula.
create function public.pilates_annual_adjustment(p_year integer)
returns table (client_id uuid, client_name text, included integer, scheduled integer,
               extra integer, suggested_cents integer, paid_cents integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_wpm smallint;
begin
  perform private.require_permission('payments.manage');
  select weeks_per_month into v_wpm from public.pilates_settings;
  return query
    with months as (
      select generate_series(make_date(p_year, 1, 1), make_date(p_year, 12, 1), interval '1 month')::date as m
    ),
    plan_months as (
      select p.client_id, mo.m, p.classes_per_week, p.monthly_price_cents
        from public.pilates_plans p
        join months mo
          on p.starts_on <= (mo.m + interval '1 month - 1 day')::date
         and (p.ends_on is null or p.ends_on >= mo.m)
    ),
    had as (
      select e.client_id, date_trunc('month', s.starts_at at time zone 'Europe/Lisbon')::date as m,
             count(*)::int as n
        from public.class_enrollments e
        join public.class_sessions s on s.id = e.session_id
       where e.kind = 'fixed'
         and e.status not in ('session_cancelled', 'withdrawn')
         and extract(year from s.starts_at at time zone 'Europe/Lisbon') = p_year
       group by 1, 2
    ),
    per_month as (
      select pm.client_id, pm.classes_per_week * v_wpm as inc, coalesce(h.n, 0) as got,
             pm.monthly_price_cents::numeric / (pm.classes_per_week * v_wpm) as per_class
        from plan_months pm
        left join had h on h.client_id = pm.client_id and h.m = pm.m
    ),
    agg as (
      select pmn.client_id, sum(inc)::int as inc, sum(got)::int as got,
             round(sum((got - inc) * per_class))::int as cents
        from per_month pmn group by pmn.client_id
    )
    select a.client_id, c.full_name, a.inc, a.got, a.got - a.inc, greatest(a.cents, 0),
           (select coalesce(sum(mp.amount_cents), 0)::int from public.manual_payments mp
             where mp.client_id = a.client_id and mp.kind = 'pilates_adjustment'
               and mp.voided_at is null and extract(year from mp.paid_on) in (p_year, p_year + 1))
      from agg a join public.clients c on c.id = a.client_id
     order by c.full_name;
end;
$$;

-- =============================================================================
-- Portal do cliente (só o próprio; o portal tem de estar aberto)
-- =============================================================================
create function private.portal_pilates_client()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_client uuid := private.current_client_id();
begin
  if v_client is null then
    perform private.portal_error('no_client', 'Cria primeiro a tua ficha.');
  end if;
  if not (select is_open from public.portal_settings) then
    perform private.portal_error('portal_closed', 'O portal ainda não está aberto.');
  end if;
  return v_client;
end;
$$;

-- Situação do cliente no Pilates (para mostrar os botões certos).
create function public.portal_pilates_status()
returns table (trial_used boolean, has_fixed boolean, cancel_notice_hours smallint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_client uuid := private.portal_pilates_client();
begin
  return query
    select exists (select 1 from public.class_enrollments e
                    where e.client_id = v_client
                      and (e.kind <> 'trial' or e.status not in ('cancelled_on_time', 'cancelled_late',
                                                                 'session_cancelled', 'withdrawn'))
                      and (e.kind = 'trial' or private.enrollment_active(e.status))),
           exists (select 1 from public.class_memberships m
                    where m.client_id = v_client
                      and (m.ends_on is null or m.ends_on >= private.lisbon_today())),
           (select ps.cancel_notice_hours from public.pilates_settings ps);
end;
$$;

-- As minhas aulas (de hoje em diante) e as reposições por usar.
create function public.portal_pilates_mine()
returns table (enrollment_id uuid, session_id uuid, starts_at timestamptz, ends_at timestamptz,
               class_name text, room text, instructor text, kind public.enrollment_kind,
               on_time_until timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_client uuid := private.portal_pilates_client();
begin
  return query
    select e.id, s.id, s.starts_at, s.ends_at,
           coalesce(t.name, sv.name), r.name, st.display_name, e.kind,
           s.starts_at - make_interval(hours => (select cancel_notice_hours from public.pilates_settings))
      from public.class_enrollments e
      join public.class_sessions s on s.id = e.session_id
      left join public.class_templates t on t.id = s.template_id
      join public.services sv on sv.id = s.service_id
      join public.resources r on r.id = s.resource_id
      join public.staff_members st on st.id = s.staff_id
     where e.client_id = v_client and e.status = 'booked'
       and s.ends_at > now() and s.status = 'scheduled'
     order by s.starts_at;
end;
$$;

create function public.portal_pilates_credits()
returns table (expires_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_client uuid := private.portal_pilates_client();
begin
  return query
    select g.expires_at from public.credit_ledger g
     where g.client_id = v_client and g.entry = 'grant'
       and g.expires_at > now() and private.grant_open(g.id)
     order by g.expires_at;
end;
$$;

-- Aulas das próximas semanas com lugares livres (sem nomes de outros alunos).
create function public.portal_pilates_sessions(p_from date, p_to date)
returns table (session_id uuid, starts_at timestamptz, ends_at timestamptz, class_name text,
               room text, instructor text, free_spots integer, is_open boolean,
               enrolled boolean, waiting boolean, can_makeup boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_client uuid := private.portal_pilates_client();
begin
  if p_to - p_from > 31 then
    perform private.portal_error('bad_request', 'No máximo um mês de cada vez.');
  end if;
  return query
    select s.id, s.starts_at, s.ends_at, coalesce(t.name, sv.name), r.name, st.display_name,
           (s.capacity - (select count(*) from public.class_enrollments e
                           where e.session_id = s.id and private.enrollment_active(e.status)))::int,
           (s.bookings_open_at is null or s.bookings_open_at <= now()),
           exists (select 1 from public.class_enrollments e
                    where e.session_id = s.id and e.client_id = v_client
                      and private.enrollment_active(e.status)),
           exists (select 1 from public.waitlist_entries w
                    where w.session_id = s.id and w.client_id = v_client
                      and w.status in ('waiting', 'offered')),
           private.next_makeup_grant(v_client, s.starts_at) is not null
      from public.class_sessions s
      left join public.class_templates t on t.id = s.template_id
      join public.services sv on sv.id = s.service_id
      join public.resources r on r.id = s.resource_id
      join public.staff_members st on st.id = s.staff_id
     where s.status = 'scheduled' and s.starts_at > now()
       and (s.starts_at at time zone 'Europe/Lisbon')::date between p_from and p_to
     order by s.starts_at;
end;
$$;

-- Marcar uma reposição ou a aula experimental.
create function public.portal_pilates_book(p_session uuid, p_kind public.enrollment_kind)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client uuid := private.portal_pilates_client();
  v_s      public.class_sessions%rowtype;
begin
  if p_kind not in ('makeup', 'trial') then
    perform private.portal_error('bad_request',
      'Online podes marcar reposições e a aula experimental. Para outras aulas fala com a receção.');
  end if;
  select * into v_s from public.class_sessions where id = p_session;
  if v_s.id is null or v_s.status <> 'scheduled' or v_s.starts_at <= now() then
    perform private.portal_error('not_found', 'Aula não encontrada.');
  end if;
  if v_s.bookings_open_at is not null and v_s.bookings_open_at > now() then
    perform private.portal_error('not_open_yet', 'As inscrições para esta aula ainda não abriram.');
  end if;
  return private.enroll(p_session, v_client, p_kind, 'portal');
end;
$$;

-- Desmarcar: com mais de 24 h fica com reposição; com menos perde a aula.
create function public.portal_pilates_cancel(p_enrollment uuid)
returns public.enrollment_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client uuid := private.portal_pilates_client();
begin
  if not exists (select 1 from public.class_enrollments where id = p_enrollment and client_id = v_client) then
    perform private.portal_error('not_found', 'Inscrição não encontrada.');
  end if;
  return private.cancel_enrollment(p_enrollment, false);
end;
$$;

-- Lista de espera de uma aula (precisa de uma reposição para a usar).
create function public.portal_pilates_waitlist_join(p_session uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client uuid := private.portal_pilates_client();
  v_s      public.class_sessions%rowtype;
  v_id     uuid;
begin
  select * into v_s from public.class_sessions where id = p_session;
  if v_s.id is null or v_s.status <> 'scheduled' or v_s.starts_at <= now() then
    perform private.portal_error('not_found', 'Aula não encontrada.');
  end if;
  if private.next_makeup_grant(v_client, v_s.starts_at) is null then
    perform private.portal_error('no_credit', 'Precisas de uma reposição para entrar na lista de espera.');
  end if;
  insert into public.waitlist_entries (client_id, session_id, created_by)
  values (v_client, p_session, null)
  returning id into v_id;
  perform private.waitlist_refresh_session(p_session);
  return v_id;
exception when unique_violation then
  perform private.portal_error('already_waiting', 'Já estás na lista de espera desta aula.');
  return null;
end;
$$;

-- Os meus pedidos na lista de espera (e vagas oferecidas).
create function public.portal_pilates_waitlist()
returns table (entry_id uuid, status public.waitlist_status, offer_expires_at timestamptz,
               session_starts_at timestamptz, class_name text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client uuid := private.portal_pilates_client();
  r        record;
begin
  -- As aulas das próximas semanas também se criam quando um cliente abre o Pilates.
  perform private.generate_sessions(null);
  for r in select distinct w.session_id, w.template_id from public.waitlist_entries w
            where w.client_id = v_client and w.status in ('waiting', 'offered')
  loop
    if r.session_id is not null then
      perform private.waitlist_refresh_session(r.session_id);
    else
      perform private.waitlist_refresh_template(r.template_id);
    end if;
  end loop;
  return query
    select w.id, w.status, w.offer_expires_at, s.starts_at, coalesce(t.name, t2.name)
      from public.waitlist_entries w
      left join public.class_sessions s on s.id = w.session_id
      left join public.class_templates t on t.id = s.template_id
      left join public.class_templates t2 on t2.id = w.template_id
     where w.client_id = v_client and w.status in ('waiting', 'offered')
     order by coalesce(s.starts_at, w.created_at);
end;
$$;

create function public.portal_pilates_waitlist_answer(p_entry uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client uuid := private.portal_pilates_client();
  v_w      public.waitlist_entries%rowtype;
begin
  select * into v_w from public.waitlist_entries where id = p_entry and client_id = v_client;
  if v_w.id is null then
    perform private.portal_error('not_found', 'Pedido não encontrado.');
  end if;
  if p_accept then
    perform private.waitlist_accept(p_entry, 'portal');
  else
    update public.waitlist_entries
       set status = case when status = 'offered' then 'declined'::public.waitlist_status else 'cancelled' end,
           resolved_at = now()
     where id = p_entry and status in ('waiting', 'offered');
    if v_w.session_id is not null then
      perform private.waitlist_refresh_session(v_w.session_id);
    else
      perform private.waitlist_refresh_template(v_w.template_id);
    end if;
  end if;
end;
$$;

-- =============================================================================
-- RLS
-- =============================================================================
alter table public.class_templates enable row level security;
alter table public.class_sessions enable row level security;
alter table public.class_memberships enable row level security;
alter table public.class_enrollments enable row level security;
alter table public.credit_ledger enable row level security;
alter table public.waitlist_entries enable row level security;
alter table public.pilates_plans enable row level security;
alter table public.manual_payments enable row level security;

-- Turmas e aulas: a equipa vê (sem dados de clientes); turmas editam-se com pilates.manage.
create policy class_templates_select on public.class_templates
  for select to authenticated using (rls.is_staff());
create policy class_templates_insert on public.class_templates
  for insert to authenticated with check (rls.has_permission('pilates.manage'));
create policy class_templates_update on public.class_templates
  for update to authenticated
  using (rls.has_permission('pilates.manage'))
  with check (rls.has_permission('pilates.manage'));
create policy class_sessions_select on public.class_sessions
  for select to authenticated using (rls.is_staff());

-- Quem está inscrito: só quem trata do Pilates.
create policy class_memberships_select on public.class_memberships
  for select to authenticated
  using (rls.has_permission('pilates.attendance') or rls.has_permission('pilates.manage'));
create policy class_enrollments_select on public.class_enrollments
  for select to authenticated
  using (rls.has_permission('pilates.attendance') or rls.has_permission('pilates.manage'));
create policy credit_ledger_select on public.credit_ledger
  for select to authenticated
  using (rls.has_permission('pilates.attendance') or rls.has_permission('pilates.manage'));
create policy waitlist_entries_select on public.waitlist_entries
  for select to authenticated
  using (rls.has_permission('pilates.attendance') or rls.has_permission('pilates.manage'));

-- Mensalidades e pagamentos.
create policy pilates_plans_select on public.pilates_plans
  for select to authenticated
  using (rls.has_permission('pilates.manage') or rls.has_permission('payments.manage'));
create policy pilates_plans_insert on public.pilates_plans
  for insert to authenticated with check (rls.has_permission('pilates.manage'));
create policy pilates_plans_update on public.pilates_plans
  for update to authenticated
  using (rls.has_permission('pilates.manage'))
  with check (rls.has_permission('pilates.manage'));
create policy manual_payments_select on public.manual_payments
  for select to authenticated
  using (rls.has_permission('payments.manage') or rls.has_permission('reports.billing'));
create policy manual_payments_insert on public.manual_payments
  for insert to authenticated
  with check (rls.has_permission('payments.manage') and voided_at is null);

select audit.track('public.class_templates');
select audit.track('public.class_sessions');
select audit.track('public.class_memberships');
select audit.track('public.class_enrollments');
select audit.track('public.credit_ledger');
select audit.track('public.waitlist_entries');
select audit.track('public.pilates_plans');
select audit.track('public.manual_payments');

-- =============================================================================
-- Permissões das funções
-- =============================================================================
do $$
declare
  f text;
begin
  -- Internas: ninguém de fora.
  foreach f in array array[
    'private.pilates_error(text, text)',
    'private.require_permission(text)',
    'private.lisbon_today()',
    'private.enrollment_active(public.enrollment_status)',
    'private.grant_open(bigint)',
    'private.next_makeup_grant(uuid, timestamptz)',
    'private.waitlist_refresh_session(uuid)',
    'private.waitlist_refresh_template(uuid)',
    'private.enroll_members(uuid)',
    'private.enroll(uuid, uuid, public.enrollment_kind, public.appointment_source)',
    'private.cancel_enrollment(uuid, boolean)',
    'private.waitlist_accept(uuid, public.appointment_source)',
    'private.end_membership(uuid, date)',
    'private.add_membership(uuid, uuid, date)',
    'private.first_free_day(uuid)',
    'private.cancel_session(uuid, text)',
    'private.generate_sessions(uuid)',
    'private.portal_pilates_client()'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;

  -- Equipa e portal: só com sessão iniciada (cada função verifica quem é).
  foreach f in array array[
    'public.pilates_ensure_sessions()',
    'public.pilates_enroll(uuid, uuid, public.enrollment_kind)',
    'public.pilates_cancel_enrollment(uuid, boolean)',
    'public.pilates_set_attendance(uuid, public.enrollment_status)',
    'public.pilates_cancel_session(uuid, text)',
    'public.pilates_update_session(uuid, smallint, uuid)',
    'public.pilates_add_membership(uuid, uuid, date)',
    'public.pilates_end_membership(uuid, date)',
    'public.pilates_waitlist_add(uuid, uuid, uuid)',
    'public.pilates_waitlist_accept(uuid)',
    'public.pilates_waitlist_cancel(uuid)',
    'public.pilates_grant_makeup(uuid, text)',
    'public.pilates_void_makeup(bigint, text)',
    'public.pilates_client_credits(uuid)',
    'public.payment_void(uuid, text)',
    'public.pilates_monthly_status(date)',
    'public.pilates_annual_adjustment(integer)',
    'public.portal_pilates_mine()',
    'public.portal_pilates_status()',
    'public.portal_pilates_credits()',
    'public.portal_pilates_sessions(date, date)',
    'public.portal_pilates_book(uuid, public.enrollment_kind)',
    'public.portal_pilates_cancel(uuid)',
    'public.portal_pilates_waitlist_join(uuid)',
    'public.portal_pilates_waitlist()',
    'public.portal_pilates_waitlist_answer(uuid, boolean)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end;
$$;

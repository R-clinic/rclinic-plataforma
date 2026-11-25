-- =============================================================================
-- Fase 1 — Agenda sem conflitos
--
-- Ideia central: tudo o que ocupa tempo (consultas, ausências e, na Fase 3,
-- aulas de Pilates) escreve uma linha em `occupancy` com QUEM (profissional)
-- e/ou ONDE (sala) e DE QUANDO A QUANDO. A base de dados recusa linhas que
-- ultrapassem a capacidade:
--   * profissional: 1 de cada vez, ou até `max_parallel` do serviço;
--   * sala: até `resources.capacity` pessoas (gabinete 1, ginásio 4, sauna 3);
--   * ausências bloqueiam tudo.
-- Exceção: a EQUIPA (profissional, colega ou receção) pode marcar por cima de
-- outra marcação do mesmo profissional com `allow_overlap` (registado na
-- auditoria). Marcações do portal/online nunca podem sobrepor-se e contam
-- sempre as marcações forçadas como ocupadas.
-- Duas proteções independentes:
--   1. trigger com bloqueio por profissional/sala (capacidades > 1);
--   2. exclusion constraints do Postgres para os casos exclusivos (= 1).
-- Pedidos em simultâneo para a mesma hora: só um passa.
-- =============================================================================

create type public.appointment_status as enum (
  'pending',            -- por confirmar
  'confirmed',          -- confirmada
  'arrived',            -- chegou
  'completed',          -- concluída
  'no_show',            -- faltou
  'cancelled_on_time',  -- cancelada a tempo
  'cancelled_late'      -- cancelada tarde
);

create type public.appointment_source as enum ('staff', 'portal', 'link');

-- Estados que ocupam a agenda.
create function private.is_active_status(s public.appointment_status)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select s not in ('cancelled_on_time', 'cancelled_late');
$$;

-- -----------------------------------------------------------------------------
-- Marcações
-- -----------------------------------------------------------------------------
create table public.appointments (
  id                  uuid primary key default gen_random_uuid(),
  client_id           uuid not null references public.clients (id),
  service_id          uuid not null references public.services (id),
  staff_id            uuid not null references public.staff_members (id),
  resource_id         uuid references public.resources (id),
  starts_at           timestamptz not null,
  ends_at             timestamptz not null,
  status              public.appointment_status not null default 'confirmed',
  source              public.appointment_source not null default 'staff',
  price_cents         integer check (price_cents >= 0),
  discount_cents      integer not null default 0 check (discount_cents >= 0),
  internal_note       text check (length(internal_note) <= 1000),
  allow_outside_hours boolean not null default false,
  allow_overlap       boolean not null default false,
  rescheduled_from_id uuid references public.appointments (id),
  cancelled_at        timestamptz,
  cancel_reason       text check (length(cancel_reason) <= 300),
  created_by          uuid references public.staff_members (id) default rls.current_staff_id(),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  check (ends_at > starts_at),
  check (ends_at - starts_at <= interval '8 hours')
);
comment on column public.appointments.internal_note is 'Nota interna da equipa. Proibido conteúdo clínico.';
comment on column public.appointments.allow_overlap is
  'Marcada pela equipa por cima de outra marcação do mesmo profissional. Nunca pelo portal.';

create index appointments_staff_time_idx on public.appointments (staff_id, starts_at);
create index appointments_resource_time_idx on public.appointments (resource_id, starts_at);
create index appointments_client_idx on public.appointments (client_id, starts_at desc);
create index appointments_time_idx on public.appointments (starts_at);

create trigger appointments_updated_at
  before update on public.appointments
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Ausências (férias, formação…) de um profissional OU bloqueio de uma sala
-- -----------------------------------------------------------------------------
create table public.time_off (
  id          uuid primary key default gen_random_uuid(),
  staff_id    uuid references public.staff_members (id) on delete cascade,
  resource_id uuid references public.resources (id) on delete cascade,
  period      tstzrange not null check (not isempty(period) and lower(period) is not null and upper(period) is not null),
  reason      text not null check (length(btrim(reason)) between 2 and 120),
  created_by  uuid references public.staff_members (id) default rls.current_staff_id(),
  created_at  timestamptz not null default now(),
  check (num_nonnulls(staff_id, resource_id) = 1)
);
create index time_off_staff_idx on public.time_off using gist (staff_id, period);

-- -----------------------------------------------------------------------------
-- Ocupação (tabela técnica; só escrita por triggers)
-- -----------------------------------------------------------------------------
create table public.occupancy (
  id             bigint generated always as identity primary key,
  source_type    text not null check (source_type in ('appointment', 'time_off', 'class_session')),
  source_id      uuid not null,
  staff_id       uuid references public.staff_members (id) on delete cascade,
  resource_id    uuid references public.resources (id) on delete cascade,
  period         tstzrange not null check (not isempty(period)),
  staff_limit    smallint not null default 1 check (staff_limit between 1 and 10),
  resource_limit smallint not null default 1 check (resource_limit between 1 and 50),
  blocks_all     boolean not null default false,
  overlap_ok     boolean not null default false,
  is_active      boolean not null default true,
  check (staff_id is not null or resource_id is not null)
);
comment on table public.occupancy is
  'Quem/onde está ocupado e quando. Garante que não há conflitos. Não editar à mão.';

create index occupancy_source_idx on public.occupancy (source_type, source_id);
create index occupancy_staff_idx on public.occupancy using gist (staff_id, period) where is_active;
create index occupancy_resource_idx on public.occupancy using gist (resource_id, period) where is_active;

-- Proteção 2: casos exclusivos nunca se sobrepõem (independente do trigger).
alter table public.occupancy
  add constraint occupancy_staff_exclusive_no_overlap
  exclude using gist (staff_id with =, period with &&)
  where (is_active and staff_id is not null and staff_limit = 1 and not overlap_ok);

alter table public.occupancy
  add constraint occupancy_resource_exclusive_no_overlap
  exclude using gist (resource_id with =, period with &&)
  where (is_active and resource_id is not null and resource_limit = 1);

-- Máximo de ocupações em simultâneo dentro de um intervalo (contando com a nova).
create function private.max_concurrency(
  p_staff_id uuid,
  p_resource_id uuid,
  p_period tstzrange,
  p_exclude_id bigint
)
returns integer
language sql
stable
set search_path = ''
as $$
  with others as (
    select o.period
      from public.occupancy o
     where o.is_active
       and o.id is distinct from p_exclude_id
       and o.period && p_period
       and ((p_staff_id is not null and o.staff_id = p_staff_id)
         or (p_resource_id is not null and o.resource_id = p_resource_id))
  ),
  points as (
    select lower(p_period) as t
    union
    select greatest(lower(period), lower(p_period)) from others
  )
  select coalesce(max(1 + (select count(*) from others where others.period @> points.t)), 1)::int
    from points;
$$;

-- Proteção 1: verifica a capacidade do profissional e da sala.
create function private.check_occupancy()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_max       integer;
  v_limit     integer;
  v_blocked   boolean;
  v_capacity  smallint;
begin
  if not new.is_active then
    return new;
  end if;

  -- Profissional ---------------------------------------------------------------
  if new.staff_id is not null then
    -- Pedidos em simultâneo para o mesmo profissional esperam uns pelos outros.
    perform pg_advisory_xact_lock(hashtextextended('occupancy:staff:' || new.staff_id::text, 0));

    select bool_or(o.blocks_all) or (new.blocks_all and count(*) > 0),
           least(new.staff_limit, coalesce(min(o.staff_limit), new.staff_limit))
      into v_blocked, v_limit
      from public.occupancy o
     where o.is_active and o.staff_id = new.staff_id
       and o.id is distinct from new.id and o.period && new.period;

    v_max := private.max_concurrency(new.staff_id, null, new.period, new.id);

    -- Sobreposição forçada pela equipa: só as ausências a impedem.
    if new.overlap_ok then
      select coalesce(bool_or(o.blocks_all), false) into v_blocked
        from public.occupancy o
       where o.is_active and o.staff_id = new.staff_id
         and o.id is distinct from new.id and o.period && new.period;
      v_max := 0;
    end if;

    if coalesce(v_blocked, false) or v_max > v_limit then
      raise exception 'Conflito de agenda: o profissional já está ocupado nesse horário.'
        using errcode = '23P01',
              detail = 'staff_id=' || new.staff_id::text || ' period=' || new.period::text,
              hint = 'conflict_staff';
    end if;
  end if;

  -- Sala ---------------------------------------------------------------------
  if new.resource_id is not null then
    perform pg_advisory_xact_lock(hashtextextended('occupancy:resource:' || new.resource_id::text, 0));

    select r.capacity into v_capacity from public.resources r where r.id = new.resource_id;
    new.resource_limit := coalesce(v_capacity, 1);

    select bool_or(o.blocks_all) or (new.blocks_all and count(*) > 0)
      into v_blocked
      from public.occupancy o
     where o.is_active and o.resource_id = new.resource_id
       and o.id is distinct from new.id and o.period && new.period;

    v_max := private.max_concurrency(null, new.resource_id, new.period, new.id);

    if coalesce(v_blocked, false) or v_max > new.resource_limit then
      raise exception 'Conflito de agenda: a sala já está ocupada (ou cheia) nesse horário.'
        using errcode = '23P01',
              detail = 'resource_id=' || new.resource_id::text || ' period=' || new.period::text,
              hint = 'conflict_resource';
    end if;
  end if;

  return new;
end;
$$;

create trigger occupancy_check
  before insert or update on public.occupancy
  for each row execute function private.check_occupancy();

-- -----------------------------------------------------------------------------
-- Validação das marcações (antes de gravar)
-- -----------------------------------------------------------------------------
create function private.validate_appointment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_service    public.services%rowtype;
  v_local_from timestamp;
  v_local_to   timestamp;
  v_needs_room boolean;
begin
  -- Cancelamento: regista a hora.
  if not private.is_active_status(new.status) and new.cancelled_at is null then
    new.cancelled_at := now();
  end if;

  -- Só valida horário/sala/serviço quando estes mudam (mudar o estado não revalida).
  if tg_op = 'UPDATE'
     and new.starts_at = old.starts_at and new.ends_at = old.ends_at
     and new.staff_id = old.staff_id and new.service_id = old.service_id
     and new.resource_id is not distinct from old.resource_id
     and new.allow_outside_hours = old.allow_outside_hours
     and new.allow_overlap = old.allow_overlap then
    return new;
  end if;

  if not private.is_active_status(new.status) then
    return new;
  end if;

  -- Só a equipa pode forçar sobreposições; o portal e as ligações nunca.
  if new.allow_overlap and new.source <> 'staff' then
    raise exception 'Marcações online não podem sobrepor-se a outras.'
      using errcode = 'check_violation', hint = 'overlap_not_allowed';
  end if;

  select * into v_service from public.services where id = new.service_id;
  if not v_service.is_active then
    raise exception 'Serviço inativo.' using errcode = 'check_violation', hint = 'service_inactive';
  end if;

  if not exists (select 1 from public.staff_members where id = new.staff_id and is_active) then
    raise exception 'Profissional inativo.' using errcode = 'check_violation', hint = 'staff_inactive';
  end if;

  if not exists (select 1 from public.staff_services
                  where staff_id = new.staff_id and service_id = new.service_id) then
    raise exception 'Este profissional não faz este serviço.'
      using errcode = 'check_violation', hint = 'staff_service';
  end if;

  v_needs_room := exists (select 1 from public.service_resources where service_id = new.service_id);
  if v_needs_room and new.resource_id is null then
    raise exception 'Este serviço precisa de uma sala.'
      using errcode = 'check_violation', hint = 'room_required';
  end if;
  if new.resource_id is not null and v_needs_room
     and not exists (select 1 from public.service_resources
                      where service_id = new.service_id and resource_id = new.resource_id) then
    raise exception 'Esta sala não serve para este serviço.'
      using errcode = 'check_violation', hint = 'room_not_allowed';
  end if;
  if new.resource_id is not null
     and not exists (select 1 from public.resources where id = new.resource_id and is_active) then
    raise exception 'Sala inativa.' using errcode = 'check_violation', hint = 'room_inactive';
  end if;

  v_local_from := new.starts_at at time zone 'Europe/Lisbon';
  v_local_to   := new.ends_at at time zone 'Europe/Lisbon';

  if exists (select 1 from public.clinic_closures where day = v_local_from::date) then
    raise exception 'A clínica está fechada nesse dia.'
      using errcode = 'check_violation', hint = 'clinic_closed';
  end if;

  if new.allow_outside_hours then
    -- Só quem tem permissão pode marcar fora do horário (o sistema pode sempre).
    if auth.uid() is not null and not rls.has_permission('agenda.outside_hours') then
      raise exception 'Sem permissão para marcar fora do horário.'
        using errcode = 'insufficient_privilege', hint = 'outside_hours_forbidden';
    end if;
  elsif v_local_from::date <> v_local_to::date
     or not exists (
       select 1 from public.working_hours w
        where w.staff_id = new.staff_id
          and w.weekday = extract(isodow from v_local_from)
          and w.start_time <= v_local_from::time
          and w.end_time >= v_local_to::time
     ) then
    raise exception 'Fora do horário de trabalho do profissional.'
      using errcode = 'check_violation', hint = 'outside_hours';
  end if;

  return new;
end;
$$;

create trigger appointments_validate
  before insert or update on public.appointments
  for each row execute function private.validate_appointment();

-- -----------------------------------------------------------------------------
-- Sincronização com a ocupação (depois de gravar)
-- -----------------------------------------------------------------------------
create function private.sync_appointment_occupancy()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_buffer  smallint;
  v_limit   smallint;
begin
  delete from public.occupancy
   where source_type = 'appointment'
     and source_id = coalesce(new.id, old.id);

  if tg_op = 'DELETE' or not private.is_active_status(new.status) then
    return null;
  end if;

  select s.buffer_min, s.max_parallel into v_buffer, v_limit
    from public.services s where s.id = new.service_id;

  insert into public.occupancy (source_type, source_id, staff_id, resource_id, period, staff_limit, overlap_ok)
  values (
    'appointment', new.id, new.staff_id, new.resource_id,
    tstzrange(new.starts_at, new.ends_at + make_interval(mins => v_buffer), '[)'),
    v_limit,
    new.allow_overlap
  );
  return null;
end;
$$;

create trigger appointments_sync_occupancy
  after insert or update or delete on public.appointments
  for each row execute function private.sync_appointment_occupancy();

create function private.sync_time_off_occupancy()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.occupancy
   where source_type = 'time_off'
     and source_id = coalesce(new.id, old.id);

  if tg_op = 'DELETE' then
    return null;
  end if;

  insert into public.occupancy (source_type, source_id, staff_id, resource_id, period, blocks_all)
  values ('time_off', new.id, new.staff_id, new.resource_id, new.period, true);
  return null;
end;
$$;

create trigger time_off_sync_occupancy
  after insert or update or delete on public.time_off
  for each row execute function private.sync_time_off_occupancy();

revoke all on function private.is_active_status(public.appointment_status) from public, anon, authenticated;
revoke all on function private.max_concurrency(uuid, uuid, tstzrange, bigint) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.appointments enable row level security;
alter table public.time_off enable row level security;
alter table public.occupancy enable row level security;

-- Ver: todos (com permissão) ou só as próprias.
create policy appointments_select on public.appointments
  for select to authenticated
  using (
    rls.has_permission('agenda.view_all')
    or (rls.has_permission('agenda.view_own') and staff_id = rls.current_staff_id())
  );

create policy appointments_insert on public.appointments
  for insert to authenticated
  with check (
    rls.has_permission('agenda.manage')
    or (rls.has_permission('agenda.manage_own') and staff_id = rls.current_staff_id())
  );

create policy appointments_update on public.appointments
  for update to authenticated
  using (
    rls.has_permission('agenda.manage')
    or (rls.has_permission('agenda.manage_own') and staff_id = rls.current_staff_id())
  )
  with check (
    rls.has_permission('agenda.manage')
    or (rls.has_permission('agenda.manage_own') and staff_id = rls.current_staff_id())
  );
-- Sem DELETE: marcações cancelam-se (estado), nunca se apagam.

create policy time_off_select on public.time_off
  for select to authenticated using (rls.is_staff());
create policy time_off_write on public.time_off
  for all to authenticated
  using (rls.has_permission('staff.manage')
         or (rls.has_permission('agenda.manage_own') and staff_id = rls.current_staff_id()))
  with check (rls.has_permission('staff.manage')
              or (rls.has_permission('agenda.manage_own') and staff_id = rls.current_staff_id()));

-- A ocupação não tem dados de clientes: a equipa pode ver (para mostrar horas livres).
create policy occupancy_select on public.occupancy
  for select to authenticated using (rls.is_staff());

select audit.track('public.appointments');
select audit.track('public.time_off');

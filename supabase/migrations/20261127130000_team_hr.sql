-- =============================================================================
-- Fase 2B — Equipa (RH): ponto, férias, faltas e baixas
--
-- Regras (Rodrigo, 2026-11-26):
--  - picar com PIN num aparelho da clínica (ou telemóvel); garantia de estar na
--    clínica por localização no momento (guarda-se só dentro/fora) e/ou rede;
--  - nada se apaga: correções anulam o registo antigo e criam um novo;
--  - férias pedidas e aprovadas → ausência na agenda (bloqueia novas marcações;
--    as que já existem ficam para a receção mudar);
--  - comprovativos (dados de saúde) só para quem tem `hr.sensitive`.
-- =============================================================================

insert into public.permissions (code, description) values
  ('hr.manage',    'Gerir ponto, férias, faltas e baixas da equipa'),
  ('hr.sensitive', 'Ver e anexar comprovativos de baixas e faltas (dados de saúde)');
insert into public.role_permissions (role_id, permission_code) values
  ('admin', 'hr.manage'),
  ('admin', 'hr.sensitive');

-- -----------------------------------------------------------------------------
-- Ausências por cima de marcações já existentes
-- -----------------------------------------------------------------------------
alter table public.time_off
  add column over_existing boolean not null default false;
comment on column public.time_off.over_existing is
  'true = férias/baixa aprovadas: bloqueia NOVAS marcações, mas aceita as que já existem (a receção muda-as).';

create or replace function private.sync_time_off_occupancy()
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

  insert into public.occupancy (source_type, source_id, staff_id, resource_id, period, blocks_all, overlap_ok)
  values ('time_off', new.id, new.staff_id, new.resource_id, new.period, true, new.over_existing);
  return null;
end;
$$;

-- A ocupação de uma marcação só se refaz quando muda algo que conta
-- (mudar o estado para "chegou" ou a nota não a refaz, nem durante uma ausência).
create or replace function private.sync_appointment_occupancy()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_buffer  smallint;
  v_limit   smallint;
begin
  if tg_op = 'UPDATE'
     and new.starts_at = old.starts_at and new.ends_at = old.ends_at
     and new.staff_id = old.staff_id and new.service_id = old.service_id
     and new.resource_id is not distinct from old.resource_id
     and new.allow_overlap = old.allow_overlap
     and private.is_active_status(new.status) = private.is_active_status(old.status) then
    return null;
  end if;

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

-- -----------------------------------------------------------------------------
-- Definições do ponto e das férias (uma linha)
-- -----------------------------------------------------------------------------
create table public.hr_settings (
  id                boolean primary key default true check (id),
  require_location  boolean not null default false,
  clinic_lat        double precision check (clinic_lat between -90 and 90),
  clinic_lng        double precision check (clinic_lng between -180 and 180),
  radius_m          smallint not null default 150 check (radius_m between 20 and 2000),
  require_network   boolean not null default false,
  allowed_ips       text[] not null default '{}',
  annual_leave_days smallint not null default 22 check (annual_leave_days between 0 and 60),
  updated_at        timestamptz not null default now(),
  check (not require_location or (clinic_lat is not null and clinic_lng is not null)),
  check (not require_network or cardinality(allowed_ips) > 0)
);
comment on table public.hr_settings is
  'Ponto: exigir localização (raio em metros) e/ou rede da clínica; dias de férias por ano (por omissão).';
insert into public.hr_settings default values;

create trigger hr_settings_updated_at
  before update on public.hr_settings
  for each row execute function private.set_updated_at();

alter table public.hr_settings enable row level security;
create policy hr_settings_select on public.hr_settings
  for select to authenticated using (rls.is_staff());
create policy hr_settings_update on public.hr_settings
  for update to authenticated
  using (rls.has_permission('hr.manage'))
  with check (rls.has_permission('hr.manage'));
select audit.track('public.hr_settings');

alter table public.staff_members
  add column annual_leave_days smallint check (annual_leave_days between 0 and 60);
comment on column public.staff_members.annual_leave_days is
  'Dias de férias por ano desta pessoa (null = o valor das definições).';

-- -----------------------------------------------------------------------------
-- PIN de cada pessoa (nunca legível; só se verifica)
-- -----------------------------------------------------------------------------
create table private.staff_pins (
  staff_id        uuid primary key references public.staff_members (id) on delete cascade,
  pin_hash        text not null,
  failed_attempts smallint not null default 0,
  locked_until    timestamptz,
  updated_at      timestamptz not null default now()
);
alter table private.staff_pins enable row level security;

create function private.valid_pin(p_pin text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_pin ~ '^[0-9]{4,6}$' and p_pin !~ '^(.)\1+$';
$$;

-- Cada pessoa define o seu PIN.
create function public.set_my_pin(p_pin text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_staff uuid := rls.current_staff_id();
begin
  if v_staff is null or not rls.is_staff() then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  if not private.valid_pin(p_pin) then
    raise exception 'O PIN tem de ter 4 a 6 algarismos e não pode ser todo igual.'
      using errcode = 'check_violation', hint = 'pin_invalid';
  end if;
  insert into private.staff_pins (staff_id, pin_hash)
  values (v_staff, extensions.crypt(p_pin, extensions.gen_salt('bf')))
  on conflict (staff_id) do update
    set pin_hash = excluded.pin_hash, failed_attempts = 0, locked_until = null, updated_at = now();
end;
$$;

-- O responsável pode apagar o PIN de alguém (a pessoa volta a definir um).
create function public.reset_staff_pin(p_staff uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not rls.has_permission('hr.manage') then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  delete from private.staff_pins where staff_id = p_staff;
end;
$$;


-- -----------------------------------------------------------------------------
-- Registos de ponto (só acrescentar; correções anulam e substituem)
-- -----------------------------------------------------------------------------
create type public.clock_kind as enum ('in', 'out', 'break_start', 'break_end');

create table public.time_clock_events (
  id           uuid primary key default gen_random_uuid(),
  staff_id     uuid not null references public.staff_members (id),
  kind         public.clock_kind not null,
  at           timestamptz not null default now(),
  source       text not null check (source in ('kiosk', 'self', 'manual')),
  location_ok  boolean,
  network_ok   boolean,
  note         text check (length(note) <= 200),
  replaces_id  uuid references public.time_clock_events (id),
  voided_at    timestamptz,
  voided_by    uuid references public.staff_members (id),
  void_reason  text check (length(void_reason) <= 200),
  created_by   uuid references public.staff_members (id) default rls.current_staff_id(),
  created_at   timestamptz not null default now()
);
comment on table public.time_clock_events is
  'Registo de ponto. Nunca se apaga: correções anulam (voided_at) e criam um registo novo (replaces_id).';
comment on column public.time_clock_events.location_ok is
  'Resultado da verificação de localização no momento (dentro/fora). Nunca se guardam coordenadas.';
create index time_clock_events_staff_at_idx on public.time_clock_events (staff_id, at);

alter table public.time_clock_events enable row level security;
create policy time_clock_select on public.time_clock_events
  for select to authenticated
  using (rls.has_permission('hr.manage')
         or (rls.is_staff() and staff_id = rls.current_staff_id()));
-- Sem políticas de escrita: só pelas funções abaixo.
select audit.track('public.time_clock_events');

-- Lista para o ecrã de picar (nomes e se já têm PIN; sem dados sensíveis).
create function public.clock_staff_list()
returns table (id uuid, name text, color text, has_pin boolean, last_kind text, last_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.display_name, m.calendar_color,
         exists (select 1 from private.staff_pins p where p.staff_id = m.id),
         e.kind::text, e.at
    from public.staff_members m
    left join lateral (
      select ev.kind, ev.at from public.time_clock_events ev
       where ev.staff_id = m.id and ev.voided_at is null
         and ev.at >= (date_trunc('day', now() at time zone 'Europe/Lisbon') at time zone 'Europe/Lisbon')
       order by ev.at desc limit 1) e on true
   where m.is_active and rls.is_staff()
   order by m.display_name;
$$;

-- Próximo registo permitido conforme o último do dia.
create function private.clock_next_ok(p_staff uuid, p_kind public.clock_kind, p_at timestamptz)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  with last as (
    select e.kind from public.time_clock_events e
     where e.staff_id = p_staff and e.voided_at is null
       and e.at <= p_at
       and (e.at at time zone 'Europe/Lisbon')::date = (p_at at time zone 'Europe/Lisbon')::date
     order by e.at desc limit 1)
  select case coalesce((select kind::text from last), 'out')
           when 'out'         then p_kind = 'in'
           when 'in'          then p_kind in ('out', 'break_start')
           when 'break_end'   then p_kind in ('out', 'break_start')
           when 'break_start' then p_kind = 'break_end'
         end;
$$;

-- Picar com PIN. Só o servidor chama (é ele que verifica a rede e a localização).
create function public.clock_punch(p_staff uuid, p_pin text, p_kind public.clock_kind,
                                   p_source text, p_location_ok boolean, p_network_ok boolean)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pin public.hr_settings%rowtype;
  v_row private.staff_pins%rowtype;
  v_now timestamptz := now();
begin
  select * into v_pin from public.hr_settings;
  select * into v_row from private.staff_pins where staff_id = p_staff for update;
  if v_row.staff_id is null then
    raise exception 'Ainda não tens PIN. Define-o em "O meu ponto".'
      using errcode = 'check_violation', hint = 'no_pin';
  end if;
  if v_row.locked_until is not null and v_row.locked_until > v_now then
    raise exception 'PIN bloqueado por tentativas erradas. Tenta daqui a 15 minutos.'
      using errcode = 'check_violation', hint = 'pin_locked';
  end if;
  if v_row.pin_hash <> extensions.crypt(p_pin, v_row.pin_hash) then
    update private.staff_pins
       set failed_attempts = failed_attempts + 1,
           locked_until = case when failed_attempts + 1 >= 5 then v_now + interval '15 minutes' end
     where staff_id = p_staff;
    -- A tentativa errada fica gravada (não se faz rollback).
    return null;
  end if;
  update private.staff_pins set failed_attempts = 0, locked_until = null where staff_id = p_staff;

  if not exists (select 1 from public.staff_members where id = p_staff and is_active) then
    raise exception 'Pessoa inativa.' using errcode = 'check_violation', hint = 'staff_inactive';
  end if;
  if v_pin.require_network and p_network_ok is not true then
    raise exception 'Só se pode picar ligado à rede da clínica.'
      using errcode = 'check_violation', hint = 'network_required';
  end if;
  if v_pin.require_location and p_location_ok is not true then
    raise exception 'Não foi possível confirmar que estás na clínica (localização).'
      using errcode = 'check_violation', hint = 'location_required';
  end if;
  if exists (select 1 from public.time_clock_events
              where staff_id = p_staff and voided_at is null and at > v_now - interval '1 minute') then
    raise exception 'Acabaste de picar. Espera um minuto.'
      using errcode = 'check_violation', hint = 'too_soon';
  end if;
  if not private.clock_next_ok(p_staff, p_kind, v_now) then
    raise exception 'Este registo não segue o anterior (ex.: duas entradas seguidas).'
      using errcode = 'check_violation', hint = 'bad_sequence';
  end if;

  insert into public.time_clock_events (staff_id, kind, at, source, location_ok, network_ok, created_by)
  values (p_staff, p_kind, v_now,
          case when p_source = 'self' then 'self' else 'kiosk' end,
          p_location_ok, p_network_ok, p_staff);
  return v_now;
end;
$$;

-- Correções (só quem gere): acrescentar um registo esquecido, ou anular um errado.
create function public.clock_add_manual(p_staff uuid, p_kind public.clock_kind, p_at timestamptz, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not rls.has_permission('hr.manage') then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Escreve o motivo da correção.' using errcode = 'check_violation', hint = 'reason_required';
  end if;
  if p_at > now() then
    raise exception 'Não se registam horas no futuro.' using errcode = 'check_violation', hint = 'future';
  end if;
  insert into public.time_clock_events (staff_id, kind, at, source, note)
  values (p_staff, p_kind, p_at, 'manual', btrim(p_reason))
  returning id into v_id;
  return v_id;
end;
$$;

create function public.clock_void(p_event uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not rls.has_permission('hr.manage') then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Escreve o motivo da correção.' using errcode = 'check_violation', hint = 'reason_required';
  end if;
  update public.time_clock_events
     set voided_at = now(), voided_by = rls.current_staff_id(), void_reason = btrim(p_reason)
   where id = p_event and voided_at is null;
end;
$$;

-- -----------------------------------------------------------------------------
-- Férias, faltas e baixas
-- -----------------------------------------------------------------------------
create type public.leave_kind as enum
  ('vacation', 'sick', 'justified', 'unjustified', 'family', 'training', 'other');
create type public.leave_status as enum ('pending', 'approved', 'rejected', 'cancelled');

create table public.leave_requests (
  id             uuid primary key default gen_random_uuid(),
  staff_id       uuid not null references public.staff_members (id),
  kind           public.leave_kind not null,
  starts_on      date not null,
  ends_on        date not null,
  status         public.leave_status not null default 'pending',
  note           text check (length(note) <= 300),
  requested_by   uuid references public.staff_members (id) default rls.current_staff_id(),
  decided_by     uuid references public.staff_members (id),
  decided_at     timestamptz,
  decision_note  text check (length(decision_note) <= 300),
  time_off_id    uuid references public.time_off (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (ends_on >= starts_on and ends_on - starts_on <= 366)
);
comment on column public.leave_requests.note is 'Nota curta. Proibido escrever motivos de saúde (vão no comprovativo).';
create index leave_requests_staff_idx on public.leave_requests (staff_id, starts_on);

create trigger leave_requests_updated_at
  before update on public.leave_requests
  for each row execute function private.set_updated_at();

alter table public.leave_requests enable row level security;
create policy leave_select on public.leave_requests
  for select to authenticated
  using (rls.has_permission('hr.manage')
         or (rls.is_staff() and staff_id = rls.current_staff_id()));
-- Cada pessoa pede para si (férias, formação, outras); baixas e faltas regista quem gere.
create policy leave_insert_own on public.leave_requests
  for insert to authenticated
  with check (rls.is_staff() and staff_id = rls.current_staff_id() and status = 'pending'
              and kind in ('vacation', 'training', 'justified', 'family', 'other'));
select audit.track('public.leave_requests');

create function private.leave_label(p_kind public.leave_kind)
returns text
language sql
immutable
set search_path = ''
as $$
  -- Texto que aparece na agenda: nunca revela saúde.
  select case p_kind
           when 'vacation' then 'Férias'
           when 'training' then 'Formação'
           else 'Ausência'
         end;
$$;

-- Dias de trabalho (segundo o horário da pessoa, sem dias de clínica fechada).
create function public.leave_working_days(p_staff uuid, p_from date, p_to date)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int
    from generate_series(p_from, p_to, interval '1 day') d
   where exists (select 1 from public.working_hours w
                  where w.staff_id = p_staff and w.weekday = extract(isodow from d))
     and not exists (select 1 from public.clinic_closures c where c.day = d::date)
     and (rls.has_permission('hr.manage') or p_staff = rls.current_staff_id());
$$;

-- Aprovar / recusar.
create function public.leave_decide(p_id uuid, p_approve boolean, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.leave_requests%rowtype;
  v_off uuid;
begin
  if not rls.has_permission('hr.manage') then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  select * into v from public.leave_requests where id = p_id for update;
  if v.id is null or v.status <> 'pending' then
    raise exception 'Este pedido já foi tratado.' using errcode = 'check_violation', hint = 'not_pending';
  end if;
  if p_approve then
    insert into public.time_off (staff_id, period, reason, over_existing)
    values (v.staff_id,
            tstzrange(v.starts_on::timestamp at time zone 'Europe/Lisbon',
                      (v.ends_on + 1)::timestamp at time zone 'Europe/Lisbon', '[)'),
            private.leave_label(v.kind), true)
    returning id into v_off;
  end if;
  update public.leave_requests
     set status = case when p_approve then 'approved' else 'rejected' end::public.leave_status,
         decided_by = rls.current_staff_id(), decided_at = now(),
         decision_note = nullif(btrim(coalesce(p_note, '')), ''),
         time_off_id = v_off
   where id = p_id;
end;
$$;

-- Registar diretamente (baixas, faltas): fica logo aprovado e bloqueia a agenda.
create function public.leave_register(p_staff uuid, p_kind public.leave_kind, p_from date, p_to date, p_note text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not rls.has_permission('hr.manage') then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  insert into public.leave_requests (staff_id, kind, starts_on, ends_on, note)
  values (p_staff, p_kind, p_from, p_to, nullif(btrim(coalesce(p_note, '')), ''))
  returning id into v_id;
  perform public.leave_decide(v_id, true, null);
  return v_id;
end;
$$;

-- Cancelar: o próprio cancela um pedido pendente; quem gere cancela qualquer um
-- (a ausência sai da agenda).
create function public.leave_cancel(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.leave_requests%rowtype;
begin
  select * into v from public.leave_requests where id = p_id for update;
  if v.id is null then
    raise exception 'Pedido não encontrado.' using errcode = 'check_violation', hint = 'not_found';
  end if;
  if not (rls.has_permission('hr.manage')
          or (v.staff_id = rls.current_staff_id() and v.status = 'pending')) then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  if v.status in ('rejected', 'cancelled') then
    return;
  end if;
  if v.time_off_id is not null then
    delete from public.time_off where id = v.time_off_id;
  end if;
  update public.leave_requests set status = 'cancelled', time_off_id = null where id = p_id;
end;
$$;

-- Marcações que ficaram por baixo de uma ausência (para a receção mudar).
create function public.leave_affected_appointments(p_id uuid)
returns table (id uuid, starts_at timestamptz, client_name text, client_phone text, service_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.starts_at, c.full_name, c.phone_e164, s.name
    from public.leave_requests l
    join public.appointments a on a.staff_id = l.staff_id
    join public.clients c on c.id = a.client_id
    join public.services s on s.id = a.service_id
   where l.id = p_id
     and (rls.has_permission('hr.manage') or rls.has_permission('agenda.view_all'))
     and private.is_active_status(a.status)
     and a.starts_at >= l.starts_on::timestamp at time zone 'Europe/Lisbon'
     and a.starts_at < (l.ends_on + 1)::timestamp at time zone 'Europe/Lisbon'
   order by a.starts_at;
$$;

-- -----------------------------------------------------------------------------
-- Comprovativos (dados de saúde): só `hr.sensitive`; cada consulta fica registada.
-- -----------------------------------------------------------------------------
create table public.leave_documents (
  id          uuid primary key default gen_random_uuid(),
  leave_id    uuid not null references public.leave_requests (id) on delete cascade,
  filename    text not null check (length(filename) between 1 and 120),
  mime        text not null check (mime in ('application/pdf', 'image/jpeg', 'image/png')),
  size_bytes  integer not null check (size_bytes between 1 and 5242880),
  content     bytea not null,
  uploaded_by uuid references public.staff_members (id) default rls.current_staff_id(),
  created_at  timestamptz not null default now()
);
comment on table public.leave_documents is
  'Comprovativos de faltas/baixas (podem ter dados de saúde). Só hr.sensitive; leitura via leave_document_get (registada).';

alter table public.leave_documents enable row level security;
-- Lista sem o conteúdo: por função. Escrever/apagar: hr.sensitive.
create policy leave_docs_insert on public.leave_documents
  for insert to authenticated with check (rls.has_permission('hr.sensitive'));
create policy leave_docs_delete on public.leave_documents
  for delete to authenticated using (rls.has_permission('hr.sensitive'));
select audit.track('public.leave_documents');

create function public.leave_documents_list(p_leave uuid)
returns table (id uuid, filename text, mime text, size_bytes integer, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select d.id, d.filename, d.mime, d.size_bytes, d.created_at
    from public.leave_documents d
   where d.leave_id = p_leave and rls.has_permission('hr.sensitive')
   order by d.created_at;
$$;

create function public.leave_document_get(p_id uuid)
returns table (filename text, mime text, content_base64 text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not rls.has_permission('hr.sensitive') then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  perform audit.record_view('public', 'leave_documents', p_id::text);
  return query
    select d.filename, d.mime, encode(d.content, 'base64')
      from public.leave_documents d where d.id = p_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Acessos às funções
-- -----------------------------------------------------------------------------
revoke all on function private.valid_pin(text) from public, anon, authenticated;
revoke all on function private.clock_next_ok(uuid, public.clock_kind, timestamptz) from public, anon, authenticated;
revoke all on function private.leave_label(public.leave_kind) from public, anon, authenticated;

revoke all on function public.set_my_pin(text) from public, anon;
revoke all on function public.reset_staff_pin(uuid) from public, anon;
revoke all on function public.clock_staff_list() from public, anon;
revoke all on function public.clock_punch(uuid, text, public.clock_kind, text, boolean, boolean) from public, anon, authenticated;
revoke all on function public.clock_add_manual(uuid, public.clock_kind, timestamptz, text) from public, anon;
revoke all on function public.clock_void(uuid, text) from public, anon;
revoke all on function public.leave_working_days(uuid, date, date) from public, anon;
revoke all on function public.leave_decide(uuid, boolean, text) from public, anon;
revoke all on function public.leave_register(uuid, public.leave_kind, date, date, text) from public, anon;
revoke all on function public.leave_cancel(uuid) from public, anon;
revoke all on function public.leave_affected_appointments(uuid) from public, anon;
revoke all on function public.leave_documents_list(uuid) from public, anon;
revoke all on function public.leave_document_get(uuid) from public, anon;

grant execute on function public.set_my_pin(text) to authenticated;
grant execute on function public.reset_staff_pin(uuid) to authenticated;
grant execute on function public.clock_staff_list() to authenticated;
grant execute on function public.clock_punch(uuid, text, public.clock_kind, text, boolean, boolean) to service_role;
grant execute on function public.clock_add_manual(uuid, public.clock_kind, timestamptz, text) to authenticated;
grant execute on function public.clock_void(uuid, text) to authenticated;
grant execute on function public.leave_working_days(uuid, date, date) to authenticated;
grant execute on function public.leave_decide(uuid, boolean, text) to authenticated;
grant execute on function public.leave_register(uuid, public.leave_kind, date, date, text) to authenticated;
grant execute on function public.leave_cancel(uuid) to authenticated;
grant execute on function public.leave_affected_appointments(uuid) to authenticated;
grant execute on function public.leave_documents_list(uuid) to authenticated;
grant execute on function public.leave_document_get(uuid) to authenticated;

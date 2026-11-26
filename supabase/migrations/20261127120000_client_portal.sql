-- =============================================================================
-- Fase 2 — Portal do cliente (base de dados)
--
-- Os clientes NUNCA leem as tabelas diretamente (as marcações têm notas internas
-- da equipa). Tudo passa por funções `portal_*` que devolvem só o que é do próprio
-- cliente e que verificam as regras do portal:
--   - só serviços com marcação online;
--   - antecedência mínima e máxima;
--   - cancelar/reagendar até X horas antes;
--   - nunca sobreposições (o portal é sempre exclusivo).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Regras do portal (uma só linha, editável pelo administrador)
-- -----------------------------------------------------------------------------
create table public.portal_settings (
  id                   boolean primary key default true check (id),
  is_open              boolean not null default false,
  cancel_cutoff_hours  smallint not null default 12 check (cancel_cutoff_hours between 0 and 168),
  min_lead_minutes     smallint not null default 120 check (min_lead_minutes between 0 and 10080),
  max_days_ahead       smallint not null default 60 check (max_days_ahead between 1 and 365),
  max_future_bookings  smallint not null default 10 check (max_future_bookings between 1 and 100),
  min_age_years        smallint not null default 16 check (min_age_years between 0 and 120),
  updated_at           timestamptz not null default now()
);
comment on table public.portal_settings is
  'Regras do portal dos clientes (Rodrigo, 2026-11-26: 12 h, 2 h, 60 dias). is_open=false até abrir a clientes.';
insert into public.portal_settings default values;

create trigger portal_settings_updated_at
  before update on public.portal_settings
  for each row execute function private.set_updated_at();

alter table public.portal_settings enable row level security;
create policy portal_settings_select on public.portal_settings
  for select to authenticated using (rls.is_staff());
create policy portal_settings_update on public.portal_settings
  for update to authenticated
  using (rls.has_permission('catalog.manage'))
  with check (rls.has_permission('catalog.manage'));
select audit.track('public.portal_settings');

-- -----------------------------------------------------------------------------
-- Conta do cliente: ligação entre a conta de acesso e a ficha
-- -----------------------------------------------------------------------------
alter table public.clients
  add column user_id uuid unique references auth.users (id) on delete set null;
comment on column public.clients.user_id is 'Conta do portal ligada a esta ficha (null = sem conta).';

-- Ficha do cliente com sessão (ativa).
create function private.current_client_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.id from public.clients c where c.user_id = auth.uid() and c.is_active;
$$;
revoke all on function private.current_client_id() from public, anon, authenticated;

create function private.portal_error(p_hint text, p_message text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception '%', p_message using errcode = 'check_violation', hint = p_hint;
end;
$$;
revoke all on function private.portal_error(text, text) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Registo: liga a conta (email já confirmado) a uma ficha.
--  - Se houver exatamente UMA ficha ativa, sem conta, com o mesmo email → liga-a.
--  - Senão cria uma ficha nova (a receção junta duplicados se for preciso).
-- -----------------------------------------------------------------------------
create function public.portal_register(p_full_name text, p_phone_e164 text, p_birth_date date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user      auth.users%rowtype;
  v_client    uuid;
  v_settings  public.portal_settings%rowtype;
  v_matches   integer;
begin
  if auth.uid() is null then
    raise exception 'sem sessão' using errcode = 'insufficient_privilege';
  end if;
  select * into v_settings from public.portal_settings;
  if not v_settings.is_open then
    perform private.portal_error('portal_closed', 'O portal ainda não está aberto.');
  end if;
  -- Membros da equipa não usam o portal com a mesma conta.
  if exists (select 1 from public.staff_members where user_id = auth.uid()) then
    perform private.portal_error('staff_account', 'Esta conta é da equipa.');
  end if;

  select * into v_user from auth.users where id = auth.uid();
  if v_user.email is null or v_user.email_confirmed_at is null then
    perform private.portal_error('email_not_confirmed', 'Confirma primeiro o teu email.');
  end if;

  select id into v_client from public.clients where user_id = auth.uid();
  if v_client is not null then
    return v_client;
  end if;

  if p_birth_date is null or p_birth_date > current_date
     or p_birth_date > (current_date - make_interval(years => v_settings.min_age_years)) then
    perform private.portal_error('too_young',
      format('É preciso ter pelo menos %s anos para criar conta.', v_settings.min_age_years));
  end if;

  select count(*) into v_matches
    from public.clients
   where lower(email) = lower(v_user.email) and user_id is null and is_active;

  if v_matches = 1 then
    update public.clients
       set user_id = auth.uid(),
           phone_e164 = coalesce(phone_e164, p_phone_e164),
           birth_date = coalesce(birth_date, p_birth_date)
     where lower(email) = lower(v_user.email) and user_id is null and is_active
    returning id into v_client;
  else
    insert into public.clients (full_name, phone_e164, email, birth_date, user_id)
    values (btrim(p_full_name), p_phone_e164, lower(v_user.email), p_birth_date, auth.uid())
    returning id into v_client;
  end if;
  return v_client;
end;
$$;

-- Os meus dados (só o que o cliente pode ver).
create function public.portal_me()
returns table (full_name text, email text, phone_e164 text, birth_date date, is_open boolean,
               cancel_cutoff_hours smallint)
language sql
stable
security definer
set search_path = ''
as $$
  select c.full_name, c.email, c.phone_e164, c.birth_date,
         (select s.is_open from public.portal_settings s),
         (select s.cancel_cutoff_hours from public.portal_settings s)
    from public.clients c
   where c.id = private.current_client_id();
$$;

-- -----------------------------------------------------------------------------
-- Serviços que o cliente pode marcar
-- -----------------------------------------------------------------------------
create function private.portal_can_book_service(p_client uuid, p_service uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.services s
     where s.id = p_service and s.is_active
       and (s.online_booking = 'everyone'
            or (s.online_booking = 'existing_clients'
                and exists (select 1 from public.appointments a
                             where a.client_id = p_client
                               and a.status in ('arrived', 'completed'))))
  );
$$;
revoke all on function private.portal_can_book_service(uuid, uuid) from public, anon, authenticated;

create function public.portal_services()
returns table (id uuid, name text, discipline text, duration_min smallint, price_cents integer,
               requires_confirmation boolean, staff jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.name, d.name, s.duration_min, s.price_cents, s.requires_confirmation,
         coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.display_name)
                                    order by m.display_name)
                     from public.staff_services ss
                     join public.staff_members m on m.id = ss.staff_id and m.is_active
                    where ss.service_id = s.id), '[]'::jsonb)
    from public.services s
    join public.disciplines d on d.id = s.discipline_id
   where private.current_client_id() is not null
     and (select is_open from public.portal_settings)
     and private.portal_can_book_service(private.current_client_id(), s.id)
   order by d.sort, s.name;
$$;

-- -----------------------------------------------------------------------------
-- Horas livres
-- -----------------------------------------------------------------------------
-- Sala livre para o serviço nesse período (null se não precisa de sala; erro se não há).
create function private.portal_pick_room(p_service uuid, p_staff uuid, p_period tstzrange,
                                         out needs_room boolean, out room uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  needs_room := exists (select 1 from public.service_resources where service_id = p_service);
  room := null;
  if not needs_room then
    return;
  end if;
  select r.id into room
    from public.service_resources sr
    join public.resources r on r.id = sr.resource_id and r.is_active and r.auto_assign
    left join public.staff_resource_preferences p
           on p.resource_id = r.id and p.staff_id = p_staff
   where sr.service_id = p_service
     and not exists (select 1 from public.occupancy o
                      where o.is_active and o.resource_id = r.id and o.blocks_all
                        and o.period && p_period)
     and private.max_concurrency(null, r.id, p_period, null) <= r.capacity
   order by p.rank nulls last, r.sort, r.name
   limit 1;
end;
$$;
revoke all on function private.portal_pick_room(uuid, uuid, tstzrange) from public, anon, authenticated;

-- Profissional livre (o portal nunca sobrepõe: qualquer ocupação ativa impede).
create function private.portal_staff_free(p_staff uuid, p_period tstzrange)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (select 1 from public.occupancy o
                      where o.is_active and o.staff_id = p_staff and o.period && p_period);
$$;
revoke all on function private.portal_staff_free(uuid, tstzrange) from public, anon, authenticated;

-- Todas as horas livres de um dia (sem verificar quem pede: uso interno).
create function private.portal_slots(p_service uuid, p_staff uuid, p_day date)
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
      join public.staff_members m on m.id = ss.staff_id and m.is_active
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
revoke all on function private.portal_slots(uuid, uuid, date) from public, anon, authenticated;

-- Horas livres para o cliente (uma linha por hora; "qualquer um" junta profissionais).
create function public.portal_available_slots(p_service uuid, p_staff uuid, p_day date)
returns table (starts_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct sl.starts_at
    from private.portal_slots(p_service, p_staff, p_day) sl
   where private.current_client_id() is not null
     and (select is_open from public.portal_settings)
     and private.portal_can_book_service(private.current_client_id(), p_service)
   order by 1;
$$;

-- -----------------------------------------------------------------------------
-- Marcar
-- -----------------------------------------------------------------------------
create function public.portal_book(p_service uuid, p_staff uuid, p_starts_at timestamptz)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client  uuid := private.current_client_id();
  v_set     public.portal_settings%rowtype;
  v_svc     public.services%rowtype;
  v_staff   uuid;
  v_period  tstzrange;
  v_room    record;
  v_id      uuid;
  v_day     date := (p_starts_at at time zone 'Europe/Lisbon')::date;
begin
  select * into v_set from public.portal_settings;
  if v_client is null then
    perform private.portal_error('no_client', 'Cria primeiro a tua ficha.');
  end if;
  if not v_set.is_open then
    perform private.portal_error('portal_closed', 'O portal ainda não está aberto.');
  end if;
  if not private.portal_can_book_service(v_client, p_service) then
    perform private.portal_error('service_not_online', 'Este serviço não se marca online.');
  end if;
  if (select count(*) from public.appointments
       where client_id = v_client and starts_at > now()
         and private.is_active_status(status)) >= v_set.max_future_bookings then
    perform private.portal_error('too_many',
      'Já tens muitas marcações futuras. Fala com a receção para marcar mais.');
  end if;

  select * into v_svc from public.services where id = p_service;
  v_period := tstzrange(p_starts_at,
                        p_starts_at + make_interval(mins => v_svc.duration_min + v_svc.buffer_min), '[)');

  -- A hora tem de estar na lista de horas livres (regras de antecedência incluídas).
  select sl.staff_id into v_staff
    from private.portal_slots(p_service, p_staff, v_day) sl
    left join lateral (
      select count(*) as n from public.appointments a
       where a.staff_id = sl.staff_id and private.is_active_status(a.status)
         and (a.starts_at at time zone 'Europe/Lisbon')::date = v_day
    ) load on true
   where sl.starts_at = p_starts_at
   order by load.n, sl.staff_id
   limit 1;
  if v_staff is null then
    perform private.portal_error('slot_unavailable', 'Essa hora já não está livre. Escolhe outra.');
  end if;

  select * into v_room from private.portal_pick_room(p_service, v_staff, v_period);

  begin
    insert into public.appointments
      (client_id, service_id, staff_id, resource_id, starts_at, ends_at, status, source, price_cents)
    values
      (v_client, p_service, v_staff, v_room.room, p_starts_at,
       p_starts_at + make_interval(mins => v_svc.duration_min),
       case when v_svc.requires_confirmation then 'pending' else 'confirmed' end::public.appointment_status,
       'portal', v_svc.price_cents)
    returning id into v_id;
  exception when exclusion_violation then
    -- Outra pessoa marcou a mesma hora no mesmo instante.
    perform private.portal_error('slot_unavailable', 'Essa hora já não está livre. Escolhe outra.');
  end;
  return v_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- As minhas marcações, cancelar e reagendar
-- -----------------------------------------------------------------------------
create function public.portal_my_appointments()
returns table (id uuid, starts_at timestamptz, ends_at timestamptz,
               status public.appointment_status, service_id uuid, service_name text,
               staff_name text, can_change boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.starts_at, a.ends_at, a.status, a.service_id, s.name, m.display_name,
         private.is_active_status(a.status)
           and a.status in ('pending', 'confirmed')
           and a.starts_at - now() >= make_interval(hours => (select cancel_cutoff_hours from public.portal_settings))
    from public.appointments a
    join public.services s on s.id = a.service_id
    join public.staff_members m on m.id = a.staff_id
   where a.client_id = private.current_client_id()
     and a.starts_at > now() - interval '180 days'
   order by a.starts_at desc;
$$;

create function private.portal_own_changeable(p_appointment uuid)
returns public.appointments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_appt public.appointments%rowtype;
begin
  select * into v_appt from public.appointments
   where id = p_appointment and client_id = private.current_client_id()
   for update;
  if v_appt.id is null then
    perform private.portal_error('not_found', 'Marcação não encontrada.');
  end if;
  if v_appt.status not in ('pending', 'confirmed') then
    perform private.portal_error('not_changeable', 'Esta marcação já não pode ser alterada.');
  end if;
  if v_appt.starts_at - now()
       < make_interval(hours => (select cancel_cutoff_hours from public.portal_settings)) then
    perform private.portal_error('too_late',
      'Falta pouco tempo para a marcação: liga para a receção para cancelar ou mudar.');
  end if;
  return v_appt;
end;
$$;
revoke all on function private.portal_own_changeable(uuid) from public, anon, authenticated;

create function public.portal_cancel(p_appointment uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.portal_own_changeable(p_appointment);
  update public.appointments
     set status = 'cancelled_on_time',
         cancel_reason = 'Cancelada pelo cliente no portal'
   where id = p_appointment;
end;
$$;

create function public.portal_reschedule(p_appointment uuid, p_staff uuid, p_starts_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old    public.appointments%rowtype;
  v_svc    public.services%rowtype;
  v_staff  uuid;
  v_room   record;
  v_period tstzrange;
  v_day    date := (p_starts_at at time zone 'Europe/Lisbon')::date;
begin
  v_old := private.portal_own_changeable(p_appointment);
  select * into v_svc from public.services where id = v_old.service_id;
  if not private.portal_can_book_service(v_old.client_id, v_old.service_id) then
    perform private.portal_error('service_not_online', 'Este serviço não se marca online.');
  end if;

  -- A marcação antiga não conta como ocupada enquanto se procura a nova hora.
  update public.occupancy set is_active = false
   where source_type = 'appointment' and source_id = v_old.id;

  select sl.staff_id into v_staff
    from private.portal_slots(v_old.service_id, p_staff, v_day) sl
   where sl.starts_at = p_starts_at
   order by (sl.staff_id = v_old.staff_id) desc, sl.staff_id
   limit 1;
  if v_staff is null then
    perform private.portal_error('slot_unavailable', 'Essa hora já não está livre. Escolhe outra.');
  end if;

  v_period := tstzrange(p_starts_at,
                        p_starts_at + make_interval(mins => v_svc.duration_min + v_svc.buffer_min), '[)');
  select * into v_room from private.portal_pick_room(v_old.service_id, v_staff, v_period);

  begin
    update public.appointments
       set starts_at = p_starts_at,
           ends_at = p_starts_at + make_interval(mins => v_svc.duration_min),
           staff_id = v_staff,
           resource_id = v_room.room,
           status = case when v_svc.requires_confirmation then 'pending' else status end
     where id = v_old.id;
  exception when exclusion_violation then
    perform private.portal_error('slot_unavailable', 'Essa hora já não está livre. Escolhe outra.');
  end;
end;
$$;

-- -----------------------------------------------------------------------------
-- Acessos: só utilizadores com sessão; nada para anónimos.
-- -----------------------------------------------------------------------------
revoke all on function public.portal_register(text, text, date) from public, anon;
revoke all on function public.portal_me() from public, anon;
revoke all on function public.portal_services() from public, anon;
revoke all on function public.portal_available_slots(uuid, uuid, date) from public, anon;
revoke all on function public.portal_book(uuid, uuid, timestamptz) from public, anon;
revoke all on function public.portal_my_appointments() from public, anon;
revoke all on function public.portal_cancel(uuid) from public, anon;
revoke all on function public.portal_reschedule(uuid, uuid, timestamptz) from public, anon;
grant execute on function public.portal_register(text, text, date) to authenticated;
grant execute on function public.portal_me() to authenticated;
grant execute on function public.portal_services() to authenticated;
grant execute on function public.portal_available_slots(uuid, uuid, date) to authenticated;
grant execute on function public.portal_book(uuid, uuid, timestamptz) to authenticated;
grant execute on function public.portal_my_appointments() to authenticated;
grant execute on function public.portal_cancel(uuid) to authenticated;
grant execute on function public.portal_reschedule(uuid, uuid, timestamptz) to authenticated;

-- O portal está aberto? (só um sim/não; serve as páginas públicas "criar conta").
create function public.portal_is_open()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select is_open from public.portal_settings;
$$;
revoke all on function public.portal_is_open() from public;
grant execute on function public.portal_is_open() to anon, authenticated;

-- Marcações em stand-by (pedido do Rodrigo, 2026-12-22): a equipa guarda uma hora para um
-- cliente que ainda não confirmou que vem. A hora fica ocupada como numa marcação normal
-- (mesmas regras de conflitos), vê-se diferente na agenda, e **nada é enviado ao cliente**
-- (nem aviso, nem lembrete) até a receção carregar em «Confirmar» (escolha do Rodrigo).
-- Sem resposta, a hora fica guardada até a receção decidir (não se desmarca sozinha).
--
-- Regra: stand-by = `standby_at` preenchido, só em marcações da equipa com o estado «Por
-- confirmar». Qualquer mudança de estado (Confirmada, Chegou, Cancelada…) tira o stand-by.

alter table public.appointments
  add column standby_at timestamptz,
  add constraint appointments_standby_check
    check (standby_at is null or (status = 'pending' and source = 'staff'));

comment on column public.appointments.standby_at is
  'Stand-by: hora guardada pela equipa até o cliente confirmar (nada é enviado ao cliente).';

-- Ao mudar de estado, sai do stand-by. Pôr em stand-by só ao criar (ou numa «Por confirmar»
-- da equipa); a hora de início do stand-by não se muda depois.
create function private.appointments_standby()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.standby_at is not null then
      new.standby_at := now();
    end if;
    return new;
  end if;
  if new.status is distinct from old.status and new.status <> 'pending' then
    new.standby_at := null;
  elsif old.standby_at is not null and new.standby_at is not null then
    new.standby_at := old.standby_at;
  elsif old.standby_at is null and new.standby_at is not null then
    new.standby_at := now();
  end if;
  return new;
end;
$$;
revoke all on function private.appointments_standby() from public, anon, authenticated;
create trigger appointments_standby
  before insert or update on public.appointments
  for each row execute function private.appointments_standby();

create index appointments_standby_idx on public.appointments (starts_at)
  where standby_at is not null;

-- Avisos pedidos pela equipa («Avisar o cliente»): as marcações em stand-by ficam de fora.
create or replace function public.messages_notify_booking(
  p_ids uuid[], p_kind text, p_old_start timestamptz default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  if not rls.is_staff() then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  if p_kind not in ('created', 'changed', 'cancelled')
     or coalesce(cardinality(p_ids), 0) not between 1 and 60 then
    raise exception 'pedido inválido' using errcode = 'check_violation';
  end if;
  -- Só marcações que esta pessoa pode gerir.
  if exists (
    select 1 from unnest(p_ids) x (id)
      left join public.appointments a on a.id = x.id
     where a.id is null
        or not (rls.has_permission('agenda.manage')
                or (rls.has_permission('agenda.manage_own') and a.staff_id = rls.current_staff_id()))
  ) then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  -- Em stand-by o cliente ainda não confirmou: não se avisa (nem ao desmarcar).
  select array_agg(a.id) into v_ids
    from public.appointments a
   where a.id = any (p_ids) and a.standby_at is null;
  if v_ids is null then
    return 0;
  end if;
  return private.enqueue_booking_notice(
    v_ids, ('booking_' || p_kind)::public.message_kind,
    case when p_kind = 'changed' then p_old_start end);
end;
$$;

-- Lembretes da véspera: sem as marcações em stand-by (igual ao anterior, mais essa regra).
create or replace function private.enqueue_reminders(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  s        public.message_settings;
  v_local  timestamp := p_now at time zone 'Europe/Lisbon';
  v_day    date;
  v_from   timestamptz;
  v_to     timestamptz;
  v_n      integer := 0;
  v_k      integer;
begin
  select * into s from public.message_settings;
  if not s.reminders_enabled or v_local::time < s.reminder_send_time then
    return 0;
  end if;
  v_day  := v_local::date + s.reminder_days_before;
  v_from := v_day::timestamp at time zone 'Europe/Lisbon';
  v_to   := (v_day + 1)::timestamp at time zone 'Europe/Lisbon';

  -- Consultas
  insert into public.message_outbox (client_id, channel, kind, appointment_id, scheduled_for, created_by)
  select a.client_id, ch.channel, 'reminder', a.id, p_now, null
    from public.appointments a
    join public.clients c on c.id = a.client_id
    join public.services sv on sv.id = a.service_id
   cross join lateral (values ('sms'::public.message_channel), ('email'::public.message_channel),
                              ('push'::public.message_channel)) ch (channel)
   where a.starts_at >= v_from and a.starts_at < v_to
     and a.status in ('pending', 'confirmed')
     and a.standby_at is null
     and not private.reminder_excluded(a.staff_id, sv.discipline_id)
     and c.is_active
     and private.consent_granted(c.id, 'reminders')
     and ((ch.channel = 'sms' and s.reminder_sms and private.sms_capable(c.phone_e164))
       or (ch.channel = 'email' and s.reminder_email and c.email is not null)
       or (ch.channel = 'push' and s.push_clients and private.has_push(c.user_id)))
  on conflict do nothing;
  get diagnostics v_k = row_count;
  v_n := v_n + v_k;

  -- Aulas de Pilates (só se ligado: quem tem lugar fixo recebe todas as semanas)
  if s.reminder_pilates then
    insert into public.message_outbox (client_id, channel, kind, enrollment_id, scheduled_for, created_by)
    select e.client_id, ch.channel, 'class_reminder', e.id, p_now, null
      from public.class_enrollments e
      join public.class_sessions ss on ss.id = e.session_id
      join public.clients c on c.id = e.client_id
      join public.services sv on sv.id = ss.service_id
     cross join lateral (values ('sms'::public.message_channel), ('email'::public.message_channel),
                                ('push'::public.message_channel)) ch (channel)
     where ss.starts_at >= v_from and ss.starts_at < v_to
       and ss.status = 'scheduled'
       and e.status = 'booked'
       and not private.reminder_excluded(ss.staff_id, sv.discipline_id)
       and c.is_active
       and private.consent_granted(c.id, 'reminders')
       and ((ch.channel = 'sms' and s.reminder_sms and private.sms_capable(c.phone_e164))
         or (ch.channel = 'email' and s.reminder_email and c.email is not null)
         or (ch.channel = 'push' and s.push_clients and private.has_push(c.user_id)))
    on conflict do nothing;
    get diagnostics v_k = row_count;
    v_n := v_n + v_k;
  end if;
  return v_n;
end;
$$;

-- Área de cliente: a marcação em stand-by não aparece (o cliente ainda não confirmou).
create or replace function public.portal_my_appointments()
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
     and a.standby_at is null
     and a.starts_at > now() - interval '180 days'
   order by a.starts_at desc;
$$;

-- Pagamentos online: uma marcação em stand-by não se paga antes (nem pela área de cliente,
-- nem pelo pedido por email). Igual ao anterior, com essa regra.
create or replace function private.appointment_open_due(p_appt uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case when a.standby_at is not null then 0 else greatest(
           greatest(coalesce(a.price_cents, 0) - coalesce(a.discount_cents, 0), 0)
           - coalesce((select sum(p.amount_cents) from public.manual_payments p
                        where p.appointment_id = a.id and p.voided_at is null), 0),
           0)::int end
    from public.appointments a
   where a.id = p_appt
     and a.client_pack_id is null
     and a.status in ('pending', 'confirmed', 'arrived', 'completed');
$$;

-- =============================================================================
-- Mensagens: escolher que especialidades e que profissionais NÃO enviam lembretes
-- (pedido do Rodrigo, 2026-12-02). Por omissão todos enviam. Vale para consultas e
-- para aulas de Pilates (instrutor). Os avisos de vaga do Pilates não mudam (foi o
-- cliente que pediu para entrar na lista de espera).
-- =============================================================================

alter table public.message_settings
  add column reminder_skip_disciplines text[] not null default '{}',
  add column reminder_skip_staff uuid[] not null default '{}';

create function private.reminder_excluded(p_staff uuid, p_discipline text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(p_staff = any (s.reminder_skip_staff), false)
      or coalesce(p_discipline = any (s.reminder_skip_disciplines), false)
    from public.message_settings s;
$$;
revoke all on function private.reminder_excluded(uuid, text) from public, anon, authenticated;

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
   cross join lateral (values ('sms'::public.message_channel), ('email'::public.message_channel)) ch (channel)
   where a.starts_at >= v_from and a.starts_at < v_to
     and a.status in ('pending', 'confirmed')
     and not private.reminder_excluded(a.staff_id, sv.discipline_id)
     and c.is_active
     and private.consent_granted(c.id, 'reminders')
     and ((ch.channel = 'sms' and s.reminder_sms and private.sms_capable(c.phone_e164))
       or (ch.channel = 'email' and s.reminder_email and c.email is not null))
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
     cross join lateral (values ('sms'::public.message_channel), ('email'::public.message_channel)) ch (channel)
     where ss.starts_at >= v_from and ss.starts_at < v_to
       and ss.status = 'scheduled'
       and e.status = 'booked'
       and not private.reminder_excluded(ss.staff_id, sv.discipline_id)
       and c.is_active
       and private.consent_granted(c.id, 'reminders')
       and ((ch.channel = 'sms' and s.reminder_sms and private.sms_capable(c.phone_e164))
         or (ch.channel = 'email' and s.reminder_email and c.email is not null))
    on conflict do nothing;
    get diagnostics v_k = row_count;
    v_n := v_n + v_k;
  end if;
  return v_n;
end;
$$;

create or replace function public.messages_claim(p_limit integer default 50, p_now timestamptz default now())
returns table (
  id uuid, channel public.message_channel, kind public.message_kind,
  to_phone text, to_email text, first_name text, starts_at timestamptz,
  offer_expires_at timestamptz, days_before smallint, sms_sender text,
  test_to text, test_body text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hour integer := extract(hour from p_now at time zone 'Europe/Lisbon');
  v_sms_ok boolean := v_hour >= 8 and v_hour < 21;
begin
  -- Reservas antigas (servidor caiu a meio): voltam à fila.
  update public.message_outbox o set status = 'queued'
   where o.status = 'sending' and o.updated_at < p_now - interval '15 minutes';

  -- O que já não faz sentido enviar.
  update public.message_outbox o
     set status = 'skipped', error = 'A marcação foi cancelada ou já passou.'
    from public.appointments a
   where o.status = 'queued' and o.appointment_id = a.id
     and (a.status not in ('pending', 'confirmed') or a.starts_at <= p_now);
  -- Especialidade ou profissional sem lembretes (mudado depois de preparar).
  update public.message_outbox o
     set status = 'skipped', error = 'Sem lembretes para esta especialidade ou profissional.'
    from public.appointments a join public.services sv on sv.id = a.service_id
   where o.status = 'queued' and o.kind = 'reminder' and o.appointment_id = a.id
     and private.reminder_excluded(a.staff_id, sv.discipline_id);
  update public.message_outbox o
     set status = 'skipped', error = 'Sem lembretes para esta especialidade ou profissional.'
    from public.class_enrollments e
    join public.class_sessions ss on ss.id = e.session_id
    join public.services sv on sv.id = ss.service_id
   where o.status = 'queued' and o.kind = 'class_reminder' and o.enrollment_id = e.id
     and private.reminder_excluded(ss.staff_id, sv.discipline_id);
  update public.message_outbox o
     set status = 'skipped', error = 'A inscrição foi cancelada ou a aula já passou.'
    from public.class_enrollments e join public.class_sessions ss on ss.id = e.session_id
   where o.status = 'queued' and o.enrollment_id = e.id
     and (e.status <> 'booked' or ss.status <> 'scheduled' or ss.starts_at <= p_now);
  update public.message_outbox o
     set status = 'skipped', error = 'A oferta da vaga já terminou.'
    from public.waitlist_entries w
   where o.status = 'queued' and o.waitlist_entry_id = w.id
     and (w.status <> 'offered' or w.offer_expires_at <= p_now);

  return query
  with picked as (
    select o.id from public.message_outbox o
     where o.status = 'queued' and o.scheduled_for <= p_now
       and (o.channel = 'email' or v_sms_ok or o.kind = 'test')
     order by o.scheduled_for
     limit greatest(1, least(p_limit, 200))
     for update skip locked
  ), upd as (
    update public.message_outbox o set status = 'sending', attempts = o.attempts + 1
      from picked where o.id = picked.id
    returning o.*
  )
  select u.id, u.channel, u.kind,
         case when u.kind = 'test' then u.to_address else c.phone_e164 end,
         case when u.kind = 'test' then u.to_address else c.email end,
         split_part(btrim(c.full_name), ' ', 1),
         coalesce(a.starts_at, ss.starts_at, ws.starts_at),
         w.offer_expires_at,
         (select ms.reminder_days_before from public.message_settings ms),
         (select ms.sms_sender from public.message_settings ms),
         u.to_address, u.body
    from upd u
    left join public.clients c on c.id = u.client_id
    left join public.appointments a on a.id = u.appointment_id
    left join public.class_enrollments e on e.id = u.enrollment_id
    left join public.class_sessions ss on ss.id = e.session_id
    left join public.waitlist_entries w on w.id = u.waitlist_entry_id
    left join public.class_sessions ws on ws.id = w.session_id;
end;
$$;
revoke all on function public.messages_claim(integer, timestamptz) from public, anon, authenticated;
grant execute on function public.messages_claim(integer, timestamptz) to service_role;

-- =============================================================================
-- Confirmar ou desmarcar pelo lembrete (melhoria n.º 1, 2026-12-19)
--
--  * Cada lembrete de consulta (SMS/email, `message_outbox.kind = 'reminder'`) recebe um
--    código aleatório (`reply_code`, 16 algarismos hexadecimais) → link `/r/<código>`.
--  * A página do link (sem entrar) mostra só o dia e a hora — nunca serviço, especialidade,
--    profissional nem nome — e dois botões: «Confirmo que vou» e «Não posso ir».
--  * Confirmar grava `appointments.client_confirmed_at` (não mexe no estado: «Pendente»
--    continua a ser a receção a confirmar marcações online).
--  * «Não posso ir» desmarca sempre (decisão do Rodrigo): a tempo → `cancelled_on_time`;
--    a menos de `portal_settings.cancel_cutoff_hours` → `cancelled_late` («desmarcou tarde»).
--    O cliente recebe o aviso de desmarcação (se autorizou) e o profissional a notificação.
--  * O link só vale até à hora da marcação. Mudar a hora apaga a confirmação.
-- =============================================================================

alter table public.appointments
  add column client_confirmed_at timestamptz;
comment on column public.appointments.client_confirmed_at is
  'Quando o cliente confirmou pelo link do lembrete. Só por reminder_reply; mudar a hora apaga.';

alter table public.message_outbox
  add column reply_code text unique check (reply_code ~ '^[0-9a-f]{16}$');
comment on column public.message_outbox.reply_code is
  'Código do link «Confirmar ou desmarcar» dos lembretes de consulta (/r/<código>).';

-- Código para cada lembrete de consulta (SMS e email têm códigos diferentes).
create function private.message_outbox_reply_code()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.kind = 'reminder' and new.appointment_id is not null and new.reply_code is null
     and new.channel in ('sms', 'email') then
    new.reply_code := encode(extensions.gen_random_bytes(8), 'hex');
  end if;
  return new;
end;
$$;
revoke all on function private.message_outbox_reply_code() from public, anon, authenticated;
create trigger message_outbox_reply_code
  before insert on public.message_outbox
  for each row execute function private.message_outbox_reply_code();

-- A confirmação só é gravada por reminder_reply (flag de transação) e cai quando a hora muda
-- ou a marcação deixa de estar ativa.
create function private.appointments_client_confirmed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if coalesce(current_setting('rclinic.reminder_reply', true), '') <> 'on' then
      new.client_confirmed_at := null;
    end if;
    return new;
  end if;
  if new.client_confirmed_at is distinct from old.client_confirmed_at
     and coalesce(current_setting('rclinic.reminder_reply', true), '') <> 'on' then
    new.client_confirmed_at := old.client_confirmed_at;
  end if;
  if new.starts_at <> old.starts_at or new.status not in ('pending', 'confirmed', 'arrived', 'completed') then
    new.client_confirmed_at := null;
  end if;
  return new;
end;
$$;
revoke all on function private.appointments_client_confirmed() from public, anon, authenticated;
create trigger appointments_client_confirmed
  before insert or update on public.appointments
  for each row execute function private.appointments_client_confirmed();

-- -----------------------------------------------------------------------------
-- Página do link: o que se pode mostrar (só dia e hora).
--   state: open | confirmed | cancelled | past | invalid
-- -----------------------------------------------------------------------------
create function public.reminder_reply_info(p_code text)
returns table (state text, starts_at timestamptz, late boolean, cutoff_hours smallint)
language sql
stable
security definer
set search_path = ''
as $$
  select case
           when a.status in ('cancelled_on_time', 'cancelled_late') then 'cancelled'
           when a.status not in ('pending', 'confirmed') or a.starts_at <= now() then 'past'
           when a.client_confirmed_at is not null then 'confirmed'
           else 'open'
         end,
         a.starts_at,
         a.starts_at - now() < make_interval(hours => s.cancel_cutoff_hours),
         s.cancel_cutoff_hours
    from public.message_outbox o
    join public.appointments a on a.id = o.appointment_id
   cross join public.portal_settings s
   where p_code ~ '^[0-9a-f]{16}$' and o.reply_code = p_code and o.kind = 'reminder';
$$;
comment on function public.reminder_reply_info(text) is
  'Link do lembrete: estado, dia e hora da consulta. Nada de serviço, profissional ou nome.';
revoke all on function public.reminder_reply_info(text) from public;
grant execute on function public.reminder_reply_info(text) to anon, authenticated;

-- Responder: 'confirm' ou 'cancel'. Devolve o novo estado (como reminder_reply_info).
create function public.reminder_reply(p_code text, p_action text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_appt public.appointments%rowtype;
  v_late boolean;
begin
  if p_code is null or p_code !~ '^[0-9a-f]{16}$' or p_action not in ('confirm', 'cancel') then
    return 'invalid';
  end if;
  select a.* into v_appt
    from public.message_outbox o
    join public.appointments a on a.id = o.appointment_id
   where o.reply_code = p_code and o.kind = 'reminder'
   for update of a;
  if v_appt.id is null then
    return 'invalid';
  end if;
  if v_appt.status in ('cancelled_on_time', 'cancelled_late') then
    return 'cancelled';
  end if;
  if v_appt.status not in ('pending', 'confirmed') or v_appt.starts_at <= now() then
    return 'past';
  end if;

  perform set_config('rclinic.reminder_reply', 'on', true);
  if p_action = 'confirm' then
    if v_appt.client_confirmed_at is null then
      update public.appointments set client_confirmed_at = now() where id = v_appt.id;
    end if;
    perform set_config('rclinic.reminder_reply', 'off', true);
    return 'confirmed';
  end if;

  v_late := v_appt.starts_at - now()
            < make_interval(hours => (select s.cancel_cutoff_hours from public.portal_settings s));
  update public.appointments
     set status = case when v_late then 'cancelled_late' else 'cancelled_on_time' end::public.appointment_status,
         cancel_reason = case when v_late
                              then 'Desmarcada pelo cliente no link do lembrete (em cima da hora)'
                              else 'Desmarcada pelo cliente no link do lembrete' end
   where id = v_appt.id;
  perform set_config('rclinic.reminder_reply', 'off', true);
  -- Aviso ao cliente (segue o consentimento dos lembretes) e notificação ao profissional.
  perform private.enqueue_booking_notice(array[v_appt.id], 'booking_cancelled', null);
  perform private.enqueue_staff_push(v_appt.staff_id, 'declined', v_appt.starts_at, null, false);
  return 'cancelled';
end;
$$;
comment on function public.reminder_reply(text, text) is
  'Link do lembrete: confirmar (client_confirmed_at) ou desmarcar (a tempo / tarde). Sem sessão.';
revoke all on function public.reminder_reply(text, text) from public;
grant execute on function public.reminder_reply(text, text) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Envio: devolve também o código do link (igual à versão anterior + reply_code).
-- -----------------------------------------------------------------------------
drop function public.messages_claim(integer, timestamptz);
create function public.messages_claim(p_limit integer default 50, p_now timestamptz default now())
returns table (
  id uuid, channel public.message_channel, kind public.message_kind,
  to_phone text, to_email text, first_name text, starts_at timestamptz,
  offer_expires_at timestamptz, days_before smallint, sms_sender text,
  test_to text, test_body text,
  details jsonb, to_user uuid, campaign_subject text, campaign_body text, unsub_code text,
  reply_code text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hour integer := extract(hour from p_now at time zone 'Europe/Lisbon');
  v_day_ok boolean := v_hour >= 8 and v_hour < 21;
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
  update public.message_outbox o
     set status = 'skipped', error = 'A marcação foi cancelada ou já passou.'
   where o.status = 'queued' and o.kind in ('booking_created', 'booking_changed')
     and not exists (
       select 1 from public.appointments a
        where a.id in (select (jsonb_array_elements_text(o.details -> 'ids'))::uuid)
          and a.status in ('pending', 'confirmed') and a.starts_at > p_now);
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
  -- Campanha: o cliente retirou a autorização entretanto.
  update public.message_outbox o
     set status = 'skipped', error = 'O cliente deixou de autorizar estas mensagens.'
   where o.status = 'queued' and o.kind = 'campaign'
     and not private.consent_granted(o.client_id,
           case when o.channel = 'sms' then 'marketing_sms' else 'marketing_email' end::public.consent_purpose);

  return query
  with picked as (
    select o.id from public.message_outbox o
     where o.status = 'queued' and o.scheduled_for <= p_now
       -- SMS e notificações só de dia (08:00–21:00); emails a qualquer hora.
       and (o.channel = 'email' or v_day_ok or o.kind = 'test')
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
         split_part(btrim(coalesce(c.full_name, sm.display_name)), ' ', 1),
         coalesce(a.starts_at, ss.starts_at, ws.starts_at),
         w.offer_expires_at,
         (select ms.reminder_days_before from public.message_settings ms),
         (select ms.sms_sender from public.message_settings ms),
         u.to_address, u.body,
         u.details,
         coalesce(sm.user_id, c.user_id),
         cp.subject, cp.body, u.unsub_code,
         u.reply_code
    from upd u
    left join public.clients c on c.id = u.client_id
    left join public.staff_members sm on sm.id = u.staff_id
    left join public.appointments a on a.id = u.appointment_id
    left join public.class_enrollments e on e.id = u.enrollment_id
    left join public.class_sessions ss on ss.id = e.session_id
    left join public.waitlist_entries w on w.id = u.waitlist_entry_id
    left join public.class_sessions ws on ws.id = w.session_id
    left join public.campaigns cp on cp.id = u.campaign_id;
end;
$$;
revoke all on function public.messages_claim(integer, timestamptz) from public, anon, authenticated;
grant execute on function public.messages_claim(integer, timestamptz) to service_role;

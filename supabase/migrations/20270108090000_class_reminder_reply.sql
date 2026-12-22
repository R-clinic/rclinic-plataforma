-- =============================================================================
-- Confirmar ou desmarcar a aula de Pilates pelo lembrete (2026-12-22, pedido do Rodrigo)
--
--  O link `/r/<código>` das consultas (20261225090000_reminder_reply.sql) passa a vir também
--  nos lembretes das aulas (`message_outbox.kind = 'class_reminder'`).
--  * «Confirmo que vou» grava `class_enrollments.client_confirmed_at` (o estado não muda).
--  * «Não posso ir» desmarca a inscrição com as regras de sempre do Pilates
--    (`private.cancel_enrollment`, igual ao portal): com pelo menos
--    `pilates_settings.cancel_notice_hours` (24 h) → «desmarcou a tempo» e fica com reposição
--    (ou recebe de volta a reposição usada); com menos → «desmarcou tarde», perde a aula.
--    O lugar fica livre e a lista de espera avança sozinha (trigger das inscrições).
--    O instrutor recebe a notificação (sem nome nem aula).
--  * A página continua a mostrar só o dia e a hora (nunca a aula, o instrutor nem o nome).
-- =============================================================================

alter table public.class_enrollments
  add column client_confirmed_at timestamptz;
comment on column public.class_enrollments.client_confirmed_at is
  'Quando o cliente confirmou a aula pelo link do lembrete. Só por reminder_reply.';

-- Só reminder_reply grava a confirmação; cai quando a inscrição deixa de estar ativa.
create function private.class_enrollments_client_confirmed()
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
  if new.status not in ('booked', 'attended') then
    new.client_confirmed_at := null;
  end if;
  return new;
end;
$$;
revoke all on function private.class_enrollments_client_confirmed() from public, anon, authenticated;
create trigger class_enrollments_client_confirmed
  before insert or update on public.class_enrollments
  for each row execute function private.class_enrollments_client_confirmed();

-- Código também nos lembretes das aulas (SMS e email têm códigos diferentes).
create or replace function private.message_outbox_reply_code()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.reply_code is null and new.channel in ('sms', 'email')
     and ((new.kind = 'reminder' and new.appointment_id is not null)
          or (new.kind = 'class_reminder' and new.enrollment_id is not null)) then
    new.reply_code := encode(extensions.gen_random_bytes(8), 'hex');
  end if;
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Página do link: o que se pode mostrar (só dia e hora).
--   state: open | confirmed | cancelled | past | invalid
--   what:  appointment | class
--   makeup: desmarcar agora dá (ou devolve) uma reposição (só aulas, a tempo)
-- -----------------------------------------------------------------------------
drop function public.reminder_reply_info(text);
create function public.reminder_reply_info(p_code text)
returns table (state text, starts_at timestamptz, late boolean, cutoff_hours smallint,
               what text, makeup boolean)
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
         s.cancel_cutoff_hours,
         'appointment',
         false
    from public.message_outbox o
    join public.appointments a on a.id = o.appointment_id
   cross join public.portal_settings s
   where p_code ~ '^[0-9a-f]{16}$' and o.reply_code = p_code and o.kind = 'reminder'
  union all
  select case
           when e.status in ('cancelled_on_time', 'cancelled_late', 'withdrawn', 'session_cancelled')
                or ss.status <> 'scheduled' then 'cancelled'
           when e.status <> 'booked' or ss.starts_at <= now() then 'past'
           when e.client_confirmed_at is not null then 'confirmed'
           else 'open'
         end,
         ss.starts_at,
         ss.starts_at - now() < make_interval(hours => ps.cancel_notice_hours),
         ps.cancel_notice_hours,
         'class',
         ss.starts_at - now() >= make_interval(hours => ps.cancel_notice_hours)
           and (e.kind in ('fixed', 'single') or (e.kind = 'makeup' and e.credit_grant_id is not null))
    from public.message_outbox o
    join public.class_enrollments e on e.id = o.enrollment_id
    join public.class_sessions ss on ss.id = e.session_id
   cross join public.pilates_settings ps
   where p_code ~ '^[0-9a-f]{16}$' and o.reply_code = p_code and o.kind = 'class_reminder';
$$;
comment on function public.reminder_reply_info(text) is
  'Link do lembrete (consulta ou aula): estado, dia e hora. Nada de serviço, profissional ou nome.';
revoke all on function public.reminder_reply_info(text) from public;
grant execute on function public.reminder_reply_info(text) to anon, authenticated;

-- Responder: 'confirm' ou 'cancel'. Devolve o novo estado (como reminder_reply_info).
create or replace function public.reminder_reply(p_code text, p_action text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_appt public.appointments%rowtype;
  v_enr  public.class_enrollments%rowtype;
  v_sess public.class_sessions%rowtype;
  v_late boolean;
begin
  if p_code is null or p_code !~ '^[0-9a-f]{16}$' or p_action not in ('confirm', 'cancel') then
    return 'invalid';
  end if;

  -- Aula de Pilates.
  select e.* into v_enr
    from public.message_outbox o
    join public.class_enrollments e on e.id = o.enrollment_id
   where o.reply_code = p_code and o.kind = 'class_reminder'
   for update of e;
  if v_enr.id is not null then
    select * into v_sess from public.class_sessions where id = v_enr.session_id;
    if v_enr.status in ('cancelled_on_time', 'cancelled_late', 'withdrawn', 'session_cancelled')
       or v_sess.status <> 'scheduled' then
      return 'cancelled';
    end if;
    if v_enr.status <> 'booked' or v_sess.starts_at <= now() then
      return 'past';
    end if;
    if p_action = 'confirm' then
      if v_enr.client_confirmed_at is null then
        perform set_config('rclinic.reminder_reply', 'on', true);
        update public.class_enrollments set client_confirmed_at = now() where id = v_enr.id;
        perform set_config('rclinic.reminder_reply', 'off', true);
      end if;
      return 'confirmed';
    end if;
    -- As regras de sempre (reposição a tempo, perde a aula tarde); a lista de espera avança.
    perform private.cancel_enrollment(v_enr.id, false);
    perform private.enqueue_staff_push(v_sess.staff_id, 'declined', v_sess.starts_at, null, false);
    return 'cancelled';
  end if;

  -- Consulta.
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
  'Link do lembrete: confirmar ou desmarcar a consulta ou a aula de Pilates. Sem sessão.';

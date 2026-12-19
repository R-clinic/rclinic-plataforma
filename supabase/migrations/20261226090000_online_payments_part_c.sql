-- =============================================================================
-- Pagamentos online, parte C (2026-12-19, decisão do Rodrigo: «Sim» à proposta)
--  * «Pagar ao marcar online» (interruptor allow_booking, desligado por omissão): uma
--    marcação feita na área de cliente, já confirmada e com preço, fica com a hora
--    guardada `booking_hold_minutes` minutos (15 por omissão) à espera do pagamento.
--  * Só MB WAY (a referência Multibanco demora dias a pagar).
--  * Sem pagamento a tempo, a tarefa automática `reservas-por-pagar` (de minuto a
--    minuto) desmarca-a e avisa o cliente; a hora fica livre outra vez. Uma tentativa
--    MB WAY ainda em curso segura a hora até ela acabar.
--  * Serviços que precisam de confirmação da receção e serviços sem preço: como antes.
--  * Paga entretanto mas já desmarcada → «Outro» + «para rever» (regra da parte A).
-- =============================================================================

alter table public.online_payment_settings
  add column allow_booking boolean not null default false,
  add column booking_hold_minutes smallint not null default 15
    check (booking_hold_minutes between 5 and 60);

alter table public.appointments add column payment_hold_until timestamptz;
comment on column public.appointments.payment_hold_until is
  'Marcada online com pagamento obrigatório: hora guardada até aqui; sem pagamento, é desmarcada.';
create index appointments_payment_hold_idx on public.appointments (payment_hold_until)
  where payment_hold_until is not null;

-- Ao marcar online (já confirmada, com preço) e com a opção ligada: guarda a hora.
create function private.appointments_payment_hold()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.online_payment_settings%rowtype;
begin
  new.payment_hold_until := null;
  if new.source <> 'portal' or new.status <> 'confirmed' or new.client_pack_id is not null
     or greatest(coalesce(new.price_cents, 0) - coalesce(new.discount_cents, 0), 0) = 0 then
    return new;
  end if;
  select * into s from public.online_payment_settings;
  if s.allow_booking and s.method_mbway then
    new.payment_hold_until := now() + make_interval(mins => s.booking_hold_minutes);
  end if;
  return new;
end;
$$;
revoke all on function private.appointments_payment_hold() from public, anon, authenticated;
create trigger appointments_payment_hold
  before insert on public.appointments
  for each row execute function private.appointments_payment_hold();

-- O prazo nunca muda depois (nem ao mudar de hora no portal).
create function private.appointments_payment_hold_keep()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.payment_hold_until := old.payment_hold_until;
  return new;
end;
$$;
revoke all on function private.appointments_payment_hold_keep() from public, anon, authenticated;
create trigger appointments_payment_hold_keep
  before update of payment_hold_until on public.appointments
  for each row execute function private.appointments_payment_hold_keep();

create or replace function private.client_payables(p_client uuid, p_kinds text[])
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with held as (
    select l ->> 'key' as key
      from public.online_payments op
     cross join lateral jsonb_array_elements(op.lines) l
     where op.client_id = p_client and op.status = 'pending' and op.expires_at > now()
  ), lines as (
    select 'm:' || m.plan_id || ':' || m.month as key, 'pilates' as kind,
           'Pilates ' || m.product_name || ' — ' || private.month_label(m.month) as label,
           m.price_cents as amount_cents, m.due_on, (m.due_on <= private.lisbon_today()) as overdue,
           jsonb_build_object('plan_id', m.plan_id, 'month', m.month) as refs, m.month::text as sort
      from private.pilates_months(
             p_client,
             coalesce((select min(pp.starts_on) from public.pilates_plans pp
                        where pp.client_id = p_client and pp.cancelled_at is null), private.lisbon_today()),
             (date_trunc('month', private.lisbon_today()) + interval '1 month')::date) m
     where 'pilates' = any (p_kinds) and m.payment_id is null and m.price_cents > 0
    union all
    select 'p:' || cp.id, 'pack', cp.name,
           cp.price_cents - private.pack_paid(cp.id), cp.starts_on, true,
           jsonb_build_object('client_pack_id', cp.id), cp.starts_on::text
      from public.client_packs cp
     where 'pack' = any (p_kinds) and cp.client_id = p_client and cp.cancelled_at is null
       and cp.price_cents - private.pack_paid(cp.id) > 0
    union all
    select 'a:' || a.id, 'appointment',
           'Consulta de ' || to_char(a.starts_at at time zone 'Europe/Lisbon', 'DD/MM/YYYY'),
           private.appointment_due(a.id), (a.starts_at at time zone 'Europe/Lisbon')::date, true,
           jsonb_build_object('appointment_id', a.id), a.starts_at::text
      from public.appointments a
     where 'appointment' = any (p_kinds) and a.client_id = p_client and a.client_pack_id is null
       and a.status in ('arrived', 'completed') and private.appointment_due(a.id) > 0
    union all
    -- Parte B: consultas marcadas (ainda por vir) que se podem pagar antes.
    select 'a:' || a.id, 'upcoming',
           'Consulta de ' || to_char(a.starts_at at time zone 'Europe/Lisbon', 'DD/MM/YYYY "às" HH24:MI'),
           private.appointment_open_due(a.id), (a.starts_at at time zone 'Europe/Lisbon')::date,
           -- Parte C: marcada online à espera do pagamento → já escolhida e com o prazo.
           a.payment_hold_until is not null and a.payment_hold_until > now(),
           jsonb_build_object('appointment_id', a.id, 'hold_until',
             case when a.payment_hold_until > now() then a.payment_hold_until end), a.starts_at::text
      from public.appointments a
     where ('upcoming' = any (p_kinds) or ('held' = any (p_kinds) and a.payment_hold_until > now()))
       and a.client_id = p_client and a.client_pack_id is null
       and a.status in ('pending', 'confirmed') and a.starts_at > now()
       and private.appointment_open_due(a.id) > 0
    union all
    -- Parte B: aulas avulsas e experimentais do Pilates ainda por pagar (preço do preçário).
    select 'e:' || e.id, 'class',
           pp.name || ' — ' || to_char(s.starts_at at time zone 'Europe/Lisbon', 'DD/MM/YYYY "às" HH24:MI'),
           pp.price_cents, (s.starts_at at time zone 'Europe/Lisbon')::date, false,
           jsonb_build_object('enrollment_id', e.id, 'pilates_product_id', pp.id), s.starts_at::text
      from public.class_enrollments e
      join public.class_sessions s on s.id = e.session_id
      join public.pilates_products pp
        on pp.is_active and pp.kind::text = e.kind::text and pp.price_cents > 0
     where 'class' = any (p_kinds) and e.client_id = p_client
       and e.kind in ('single', 'trial') and e.status in ('booked', 'attended')
       and s.status <> 'cancelled'
       and not exists (select 1 from public.manual_payments mp
                        where mp.enrollment_id = e.id and mp.voided_at is null)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'key', l.key, 'kind', l.kind, 'label', l.label, 'amount_cents', l.amount_cents,
           'due_on', l.due_on, 'overdue', l.overdue) || l.refs
         order by l.kind = 'pilates', l.sort), '[]'::jsonb)
    from lines l
   where l.key not in (select h.key from held h where h.key is not null);
$$;

create or replace function private.online_kinds()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select array_remove(array[
           case when s.allow_pilates then 'pilates' end,
           case when s.allow_packs then 'pack' end,
           case when s.allow_debts then 'appointment' end,
           case when s.allow_upcoming then 'upcoming' end,
           case when s.allow_classes then 'class' end,
           case when s.allow_booking then 'held' end], null)
    from public.online_payment_settings s;
$$;

create or replace function public.portal_payment_start(p_keys text[], p_method text, p_provider text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client uuid := private.current_client_id();
  v_lines jsonb;
begin
  if v_client is null then
    raise exception 'Sem ficha de cliente.' using errcode = 'insufficient_privilege';
  end if;
  if cardinality(private.online_kinds()) = 0 then
    perform private.billing_error('online_off', 'Os pagamentos online não estão disponíveis.');
  end if;
  -- Um pagamento de cada vez: o cliente não fica com vários pedidos em aberto ao mesmo tempo.
  perform 1 from public.clients where id = v_client for update;
  if (select count(*) from public.online_payments
       where client_id = v_client and status = 'pending' and expires_at > now()) >= 3 then
    perform private.billing_error('online_too_many', 'Já tem pagamentos em curso. Conclua-os primeiro.');
  end if;
  v_lines := private.pick_payables(v_client, private.online_kinds(), p_keys);
  -- Parte C: a hora só fica guardada uns minutos → só MB WAY (a referência demora dias).
  if p_method <> 'mbway' and exists (select 1 from jsonb_array_elements(v_lines) l
                                      where l ->> 'hold_until' is not null) then
    perform private.billing_error('online_hold_mbway',
      'Para guardar a hora, pague por MB WAY (a referência Multibanco demora demasiado).');
  end if;
  return private.online_payment_create(v_client, null, v_lines, p_method, p_provider);
end;
$$;

-- Para a área de cliente: depois de marcar, há pagamento a fazer? (só a própria marcação)
create function public.portal_booking_payment(p_appointment uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('key', 'a:' || a.id, 'hold_until', a.payment_hold_until,
                            'amount_cents', private.appointment_open_due(a.id))
    from public.appointments a
   where a.id = p_appointment and a.client_id = private.current_client_id()
     and a.payment_hold_until > now() and a.status in ('pending', 'confirmed')
     and private.appointment_open_due(a.id) > 0;
$$;

-- Para o assistente de marcação: avisar antes de marcar.
create function public.portal_booking_pay_info()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('required', s.allow_booking and s.method_mbway,
                            'hold_minutes', s.booking_hold_minutes)
    from public.online_payment_settings s
   where private.current_client_id() is not null;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.portal_booking_payment(uuid)',
    'public.portal_booking_pay_info()'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- Sem pagamento a tempo → desmarcada (avisa o cliente; a hora fica livre)
-- -----------------------------------------------------------------------------
create function private.booking_holds_expire()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  with gone as (
    update public.appointments a
       set status = 'cancelled_on_time', cancelled_at = now(),
           cancel_reason = 'Marcação online não paga a tempo'
     where a.payment_hold_until <= now()
       and a.status in ('pending', 'confirmed')
       and private.appointment_open_due(a.id) > 0
       -- Um MB WAY ainda em curso segura a hora até acabar.
       and not exists (select 1 from public.online_payments op
                         cross join lateral jsonb_array_elements(op.lines) l
                        where op.client_id = a.client_id and op.status = 'pending'
                          and op.expires_at > now() and l ->> 'key' = 'a:' || a.id)
    returning a.id
  )
  select array_agg(id) into v_ids from gone;
  if v_ids is not null then
    perform private.enqueue_booking_notice(v_ids, 'booking_cancelled');
  end if;
  return coalesce(cardinality(v_ids), 0);
end;
$$;
revoke all on function private.booking_holds_expire() from public, anon, authenticated;

select cron.schedule('reservas-por-pagar', '* * * * *', 'select private.booking_holds_expire()');

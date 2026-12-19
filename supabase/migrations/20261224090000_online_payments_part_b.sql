-- =============================================================================
-- Pagamentos online, parte B (2026-12-19, escolha do Rodrigo: «quero todas»)
--  * «Pagar antes da consulta»: consultas marcadas («Pendente»/«Confirmada», ainda por
--    vir, sem pack) aparecem em «Por pagar» (tipo 'upcoming'; chave a:<marcação>, a
--    mesma das consultas em dívida). Opcional: nunca é obrigatório pagar antes.
--  * «Aula avulsa ou experimental»: inscrições single/trial (inscrito ou veio) sem
--    pagamento, ao preço do preçário do Pilates (tipo 'class'; chave e:<inscrição>);
--    o recebimento é 'pilates_single' com o artigo (como na receção).
--  * Cada uma com o seu interruptor (desligados por omissão).
--  * Consulta ou aula paga online e depois desmarcada: o dinheiro fica a favor do
--    cliente e o pagamento online fica «para rever» na Caixa (a receção decide).
-- =============================================================================

alter table public.online_payment_settings
  add column allow_upcoming boolean not null default false,
  add column allow_classes  boolean not null default false;

-- Tipos todos (para a receção escolher o que pedir por email).
create function private.all_payable_kinds()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['pilates', 'pack', 'appointment', 'upcoming', 'class'];
$$;
revoke all on function private.all_payable_kinds() from public, anon, authenticated;

-- O que falta pagar de uma marcação não cancelada (feita ou por vir, sem pack).
create function private.appointment_open_due(p_appt uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(
           greatest(coalesce(a.price_cents, 0) - coalesce(a.discount_cents, 0), 0)
           - coalesce((select sum(p.amount_cents) from public.manual_payments p
                        where p.appointment_id = a.id and p.voided_at is null), 0),
           0)::int
    from public.appointments a
   where a.id = p_appt
     and a.client_pack_id is null
     and a.status in ('pending', 'confirmed', 'arrived', 'completed');
$$;
revoke all on function private.appointment_open_due(uuid) from public, anon, authenticated;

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
           private.appointment_open_due(a.id), (a.starts_at at time zone 'Europe/Lisbon')::date, false,
           jsonb_build_object('appointment_id', a.id), a.starts_at::text
      from public.appointments a
     where 'upcoming' = any (p_kinds) and a.client_id = p_client and a.client_pack_id is null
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
           case when s.allow_classes then 'class' end], null)
    from public.online_payment_settings s;
$$;

create or replace function public.client_payables_staff(p_client uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('payments.manage');
  return jsonb_build_object(
    'enabled', (select allow_requests from public.online_payment_settings),
    'has_email', exists (select 1 from public.clients c
                          where c.id = p_client and nullif(btrim(coalesce(c.email, '')), '') is not null),
    'lines', private.client_payables(p_client, private.all_payable_kinds()),
    'requests', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', r.id, 'amount_cents', r.amount_cents, 'lines', r.lines,
               'status', case when r.status = 'open' and r.expires_at <= now() then 'expired' else r.status end,
               'expires_at', r.expires_at, 'email_status', r.email_status,
               'created_at', r.created_at, 'paid_at', r.paid_at, 'cancel_reason', r.cancel_reason)
             order by r.created_at desc)
        from (select * from public.payment_requests where client_id = p_client
               order by created_at desc limit 20) r), '[]'::jsonb));
end;
$$;

create or replace function public.payment_request_create(p_client uuid, p_keys text[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lines jsonb;
  v_row public.payment_requests%rowtype;
begin
  perform private.require_permission('payments.manage');
  if not (select allow_requests from public.online_payment_settings) then
    perform private.billing_error('online_off', 'Os pedidos de pagamento estão desligados (Definições → Pagamentos online).');
  end if;
  if not exists (select 1 from public.clients where id = p_client) then
    raise exception 'cliente não encontrado' using errcode = 'no_data_found';
  end if;
  v_lines := private.pick_payables(p_client, private.all_payable_kinds(), p_keys);
  insert into public.payment_requests (client_id, lines, amount_cents, expires_at)
  values (p_client, v_lines, private.lines_total(v_lines),
          now() + make_interval(days => (select request_days from public.online_payment_settings)))
  returning * into v_row;
  return jsonb_build_object('id', v_row.id, 'code', v_row.code, 'amount_cents', v_row.amount_cents,
                            'expires_at', v_row.expires_at);
end;
$$;

create or replace function public.payment_request_start(p_code text, p_method text, p_provider text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.payment_requests%rowtype;
  v_now jsonb;
begin
  select * into r from public.payment_requests where code = p_code and length(p_code) = 36 for update;
  if r.id is null or r.status <> 'open' or r.expires_at <= now()
     or not (select allow_requests from public.online_payment_settings) then
    perform private.billing_error('online_request', 'Este pedido de pagamento já não está válido.');
  end if;
  if (select count(*) from public.online_payments
       where request_id = r.id and status = 'pending' and expires_at > now()) >= 3 then
    perform private.billing_error('online_too_many', 'Já há pagamentos em curso para este pedido.');
  end if;
  -- Confirma que tudo continua por pagar (a receção pode ter recebido entretanto).
  v_now := private.client_payables(r.client_id, private.all_payable_kinds());
  if exists (select 1 from jsonb_array_elements(r.lines) l
              where not exists (select 1 from jsonb_array_elements(v_now) n
                                 where n ->> 'key' = l ->> 'key'
                                   and (n ->> 'amount_cents')::int >= (l ->> 'amount_cents')::int)) then
    perform private.billing_error('online_changed',
      'Este pedido mudou entretanto. Fale com a receção da Rclinic.');
  end if;
  return private.online_payment_create(r.client_id, r.id, r.lines, p_method, p_provider);
end;
$$;

create or replace function public.online_payment_confirm(p_id uuid, p_provider_ref text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  op public.online_payments%rowtype;
  l jsonb;
  v_left integer;
  v_amount integer;
  v_extra integer;
  v_id uuid;
  v_ids uuid[] := '{}';
  v_review text[] := '{}';
  v_method public.payment_method;
  v_today date := private.lisbon_today();
  v_nif text;
  v_job uuid;
  v_month date;
  v_row record;
begin
  select * into op from public.online_payments where id = p_id for update;
  if op.id is null then
    raise exception 'pagamento online não encontrado' using errcode = 'no_data_found';
  end if;
  if op.status = 'paid' then
    return jsonb_build_object('id', op.id, 'already', true);
  end if;
  v_method := (case op.method when 'mbway' then 'mbway' else 'mb_reference' end)::public.payment_method;

  -- Os recebimentos do pagamento online pedem a fatura de uma só vez (abaixo).
  perform set_config('rclinic.sale_checkout', 'on', true);
  perform 1 from public.clients where id = op.client_id for update;

  for l in select * from jsonb_array_elements(op.lines) loop
    v_amount := (l ->> 'amount_cents')::int;
    v_extra := 0;
    if l ->> 'kind' = 'pilates' then
      v_month := (l ->> 'month')::date;
      select * into v_row from private.pilates_months(op.client_id, v_month, v_month);
      if v_row.plan_id is null or v_row.payment_id is not null then
        v_extra := v_amount;
      else
        insert into public.manual_payments (client_id, kind, plan_id, period_month, amount_cents, method,
                                            paid_on, online_payment_id)
        values (op.client_id, 'pilates_monthly', v_row.plan_id, v_month, v_amount, v_method, v_today, op.id)
        returning id into v_id;
        v_ids := v_ids || v_id;
      end if;
    elsif l ->> 'kind' = 'pack' then
      select cp.price_cents - private.pack_paid(cp.id) into v_left
        from public.client_packs cp
       where cp.id = (l ->> 'client_pack_id')::uuid and cp.client_id = op.client_id and cp.cancelled_at is null;
      v_left := greatest(coalesce(v_left, 0), 0);
      if least(v_left, v_amount) > 0 then
        insert into public.manual_payments (client_id, kind, client_pack_id, amount_cents, method, paid_on,
                                            online_payment_id)
        values (op.client_id, 'pack', (l ->> 'client_pack_id')::uuid, least(v_left, v_amount), v_method,
                v_today, op.id)
        returning id into v_id;
        v_ids := v_ids || v_id;
      end if;
      v_extra := v_amount - least(v_left, v_amount);
    elsif l ->> 'kind' in ('appointment', 'upcoming') then
      -- Feita ou ainda por vir: o que falta pagar (desmarcada entretanto = nada).
      v_left := coalesce(private.appointment_open_due((l ->> 'appointment_id')::uuid), 0);
      if least(v_left, v_amount) > 0 then
        insert into public.manual_payments (client_id, kind, appointment_id, amount_cents, method, paid_on,
                                            online_payment_id)
        values (op.client_id, 'appointment', (l ->> 'appointment_id')::uuid, least(v_left, v_amount),
                v_method, v_today, op.id)
        returning id into v_id;
        v_ids := v_ids || v_id;
      end if;
      v_extra := v_amount - least(v_left, v_amount);
    elsif l ->> 'kind' = 'class' then
      -- Aula avulsa/experimental: ainda inscrito e ainda sem pagamento.
      if exists (select 1 from public.class_enrollments e
                  where e.id = (l ->> 'enrollment_id')::uuid and e.client_id = op.client_id
                    and e.status in ('booked', 'attended'))
         and not exists (select 1 from public.manual_payments mp
                          where mp.enrollment_id = (l ->> 'enrollment_id')::uuid and mp.voided_at is null) then
        insert into public.manual_payments (client_id, kind, enrollment_id, pilates_product_id, amount_cents,
                                            method, paid_on, online_payment_id)
        values (op.client_id, 'pilates_single', (l ->> 'enrollment_id')::uuid,
                (l ->> 'pilates_product_id')::uuid, v_amount, v_method, v_today, op.id)
        returning id into v_id;
        v_ids := v_ids || v_id;
      else
        v_extra := v_amount;
      end if;
    else
      v_extra := v_amount;
    end if;

    -- Já estava pago (ou mudou): o dinheiro fica registado como "Outro" e a receção revê.
    if v_extra > 0 then
      insert into public.manual_payments (client_id, kind, amount_cents, method, paid_on, note, online_payment_id)
      values (op.client_id, 'other', v_extra, v_method, v_today,
              left('Pago online a mais: ' || coalesce(l ->> 'label', 'linha'), 200), op.id)
      returning id into v_id;
      v_review := v_review || (coalesce(l ->> 'label', 'linha') || ': já estava pago ou mudou');
    end if;
  end loop;

  perform set_config('rclinic.sale_checkout', '', true);

  update public.online_payments
     set status = 'paid', paid_at = now(), provider_ref = coalesce(p_provider_ref, provider_ref),
         needs_review = cardinality(v_review) > 0,
         review_note = nullif(left(array_to_string(v_review, '; '), 300), ''),
         error = null
   where id = op.id;
  if op.request_id is not null then
    update public.payment_requests set status = 'paid', paid_at = now()
     where id = op.request_id and status = 'open';
  end if;

  -- Fatura-recibo no Moloni (se ligado): NIF da ficha; enviada por email se houver.
  -- Os recebimentos "a mais" ficam por faturar até a receção rever.
  if cardinality(v_ids) > 0 and exists (select 1 from public.invoicing_settings s where s.moloni_enabled) then
    v_nif := private.client_invoice_nif(op.client_id);
    if private.invoice_final_consumer_ok(v_nif, (select sum(amount_cents)::int from public.manual_payments
                                                  where id = any (v_ids))) then
      insert into public.invoice_jobs (client_id, nif, total_cents, source, delivery)
      select op.client_id, v_nif, sum(p.amount_cents)::int, 'auto',
             case when exists (select 1 from public.clients c where c.id = op.client_id
                                 and nullif(btrim(coalesce(c.email, '')), '') is not null) then 'email' end
        from public.manual_payments p where p.id = any (v_ids)
      returning id into v_job;
      insert into public.invoice_job_payments (job_id, payment_id) select v_job, unnest(v_ids);
    end if;
  end if;

  return jsonb_build_object('id', op.id, 'already', false, 'payments', to_jsonb(v_ids),
                            'needs_review', cardinality(v_review) > 0, 'job', v_job);
end;
$$;

-- -----------------------------------------------------------------------------
-- Paga online e depois desmarcada → «para rever» na Caixa (a receção decide o que
-- fazer ao dinheiro: fica a favor do cliente ou devolve-se).
-- -----------------------------------------------------------------------------
create function private.online_paid_cancelled()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note text;
  v_ids uuid[];
begin
  if old.status = new.status then
    return new;
  end if;
  if tg_table_name = 'appointments' then
    if new.status::text not in ('cancelled_on_time', 'cancelled_late') then
      return new;
    end if;
    v_note := 'Consulta paga online foi desmarcada';
    select array_agg(distinct mp.online_payment_id) into v_ids
      from public.manual_payments mp
     where mp.appointment_id = new.id and mp.voided_at is null and mp.online_payment_id is not null;
  else
    if new.status::text not in ('cancelled_on_time', 'cancelled_late', 'session_cancelled', 'withdrawn') then
      return new;
    end if;
    v_note := 'Aula paga online foi desmarcada';
    select array_agg(distinct mp.online_payment_id) into v_ids
      from public.manual_payments mp
     where mp.enrollment_id = new.id and mp.voided_at is null and mp.online_payment_id is not null;
  end if;
  if v_ids is not null then
    update public.online_payments op
       set needs_review = true, reviewed_at = null, reviewed_by = null,
           review_note = left(concat_ws('; ', nullif(op.review_note, ''), v_note), 300)
     where op.id = any (v_ids);
  end if;
  return new;
end;
$$;
revoke all on function private.online_paid_cancelled() from public, anon, authenticated;
create trigger appointments_online_paid_cancelled
  after update of status on public.appointments
  for each row execute function private.online_paid_cancelled();
create trigger class_enrollments_online_paid_cancelled
  after update of status on public.class_enrollments
  for each row execute function private.online_paid_cancelled();

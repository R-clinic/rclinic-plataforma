-- =============================================================================
-- Pilates: mensalidades por vários meses, pagar vários meses de uma vez,
-- dívida do Pilates (ficha do cliente e Caixa) e mensalidade no portal.
--
-- Regras:
--  * Cada mês conta UMA vez por cliente: vale a mensalidade em vigor mais recente
--    desse mês (numa mudança a meio do mês não se cobra duas vezes).
--  * Um mês está pago quando há um pagamento de mensalidade (não anulado) desse mês;
--    o valor registado pela receção é o combinado (ex.: 1.º mês incompleto).
--  * Um mês por pagar passa a dívida no "dia limite" (pilates_settings.monthly_due_day,
--    editável em Definições → Pilates); antes disso está só "por pagar".
-- =============================================================================

alter table public.pilates_settings
  add column monthly_due_day smallint not null default 8 check (monthly_due_day between 1 and 28);
comment on column public.pilates_settings.monthly_due_day is
  'Dia do mês a partir do qual uma mensalidade por pagar conta como dívida.';

-- Meses de mensalidade de um cliente (ou de todos, p_client null) entre duas datas.
create function private.pilates_months(p_client uuid, p_from date, p_to date)
returns table (client_id uuid, month date, plan_id uuid, price_cents integer, product_name text,
               classes_per_week smallint, payment_id uuid, paid_cents integer, due_on date)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct on (p.client_id, m.month)
         p.client_id, m.month, p.id, p.monthly_price_cents,
         coalesce(pr.name, p.classes_per_week || '×/semana'), p.classes_per_week,
         pay.id, pay.paid,
         greatest(m.month + (s.monthly_due_day - 1), p.starts_on)
    from generate_series(date_trunc('month', p_from), date_trunc('month', p_to), interval '1 month') g
   cross join lateral (select g::date as month) m
    join public.pilates_plans p
      on p.cancelled_at is null
     and p.starts_on <= private.month_end(m.month)
     and (p.ends_on is null or p.ends_on >= m.month)
     and (p_client is null or p.client_id = p_client)
    left join public.pilates_products pr on pr.id = p.product_id
   cross join public.pilates_settings s
    left join lateral (
      select (array_agg(mp.id order by mp.created_at desc))[1] as id,
             sum(mp.amount_cents)::int as paid
        from public.manual_payments mp
       where mp.client_id = p.client_id and mp.period_month = m.month
         and mp.kind = 'pilates_monthly' and mp.voided_at is null) pay on true
   order by p.client_id, m.month, p.starts_on desc;
$$;
revoke all on function private.pilates_months(uuid, date, date) from public, anon, authenticated;

-- Mensalidades do Pilates em dívida de um cliente (meses passados do dia limite, sem pagamento).
create function private.pilates_due(p_client uuid)
returns table (month date, plan_id uuid, price_cents integer, product_name text, due_on date)
language sql
stable
security definer
set search_path = ''
as $$
  select m.month, m.plan_id, m.price_cents, m.product_name, m.due_on
    from private.pilates_months(
           p_client,
           coalesce((select min(starts_on) from public.pilates_plans
                      where client_id = p_client and cancelled_at is null), private.lisbon_today()),
           private.lisbon_today()) m
   where m.payment_id is null and m.due_on <= private.lisbon_today() and m.price_cents > 0
   order by m.month;
$$;
revoke all on function private.pilates_due(uuid) from public, anon, authenticated;

-- Dívida total: marcações feitas por pagar + packs por pagar + mensalidades do Pilates em dívida.
create or replace function private.client_debt(p_client uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select (
    coalesce((select sum(private.appointment_due(a.id)) from public.appointments a
               where a.client_id = p_client and a.client_pack_id is null
                 and a.status in ('arrived', 'completed')), 0)
  + coalesce((select sum(greatest(cp.price_cents - private.pack_paid(cp.id), 0))
                from public.client_packs cp
               where cp.client_id = p_client and cp.cancelled_at is null), 0)
  + coalesce((select sum(d.price_cents) from private.pilates_due(p_client) d), 0))::int;
$$;

-- Conta do cliente: acrescenta as mensalidades do Pilates em dívida.
create or replace function public.client_account(p_client uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('payments.manage');
  return jsonb_build_object(
    'packs', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', cp.id, 'name', cp.name, 'sessions_total', cp.sessions_total,
               'used', private.pack_used(cp.id), 'price_cents', cp.price_cents,
               'paid_cents', private.pack_paid(cp.id), 'starts_on', cp.starts_on,
               'expires_on', cp.expires_on, 'cancelled', cp.cancelled_at is not null,
               'cancel_reason', cp.cancel_reason,
               'services', (select coalesce(jsonb_agg(s.service_id), '[]'::jsonb)
                              from public.pack_type_services s where s.pack_type_id = cp.pack_type_id))
             order by (cp.cancelled_at is null) desc, cp.created_at desc)
        from public.client_packs cp where cp.client_id = p_client), '[]'::jsonb),
    'unpaid', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', a.id, 'starts_at', a.starts_at, 'service', s.name,
               'due_cents', private.appointment_due(a.id),
               'price_cents', greatest(coalesce(a.price_cents, 0) - a.discount_cents, 0))
             order by a.starts_at)
        from public.appointments a
        join public.services s on s.id = a.service_id
       where a.client_id = p_client and private.appointment_due(a.id) > 0), '[]'::jsonb),
    'pilates_due', coalesce((
      select jsonb_agg(jsonb_build_object(
               'month', d.month, 'plan_id', d.plan_id, 'price_cents', d.price_cents,
               'product_name', d.product_name, 'due_on', d.due_on) order by d.month)
        from private.pilates_due(p_client) d), '[]'::jsonb),
    'payments', coalesce((
      select jsonb_agg(private.payment_json(p) order by p.paid_on desc, p.created_at desc)
        from (select * from public.manual_payments where client_id = p_client
               order by paid_on desc, created_at desc limit 100) p), '[]'::jsonb));
end;
$$;

-- Caixa: quem deve passa a incluir quem tem mensalidades do Pilates.
create or replace function public.cash_summary(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (rls.has_permission('payments.manage') or rls.has_permission('reports.billing')
          or auth.role() = 'service_role') then
    raise exception 'Sem permissão.' using errcode = 'insufficient_privilege', hint = 'no_permission';
  end if;
  if p_to < p_from or p_to - p_from > 400 then
    perform private.billing_error('range', 'Período inválido (máximo ~1 ano).');
  end if;
  return jsonb_build_object(
    'totals', coalesce((
      select jsonb_agg(jsonb_build_object('method', t.method, 'state', t.state,
                                          'count', t.n, 'amount_cents', t.total))
        from (select p.method, private.invoice_state(p.id) as state,
                     count(*)::int as n, sum(p.amount_cents)::bigint as total
                from public.manual_payments p
               where p.voided_at is null and p.paid_on between p_from and p_to
               group by 1, 2) t), '[]'::jsonb),
    'payments', coalesce((
      select jsonb_agg(private.payment_json(p) || jsonb_build_object('client_name', c.full_name, 'client_nif', c.nif)
                       order by p.paid_on desc, p.created_at desc)
        from public.manual_payments p
        join public.clients c on c.id = p.client_id
       where p.paid_on between p_from and p_to), '[]'::jsonb),
    'pending', coalesce((
      select jsonb_agg(private.payment_json(p) || jsonb_build_object('client_name', c.full_name, 'client_nif', c.nif)
                       order by p.paid_on, p.created_at)
        from public.manual_payments p
        join public.clients c on c.id = p.client_id
       where p.voided_at is null and private.invoice_state(p.id) = 'pending'), '[]'::jsonb),
    'debtors', coalesce((
      select jsonb_agg(jsonb_build_object('client_id', d.id, 'client_name', d.full_name,
                                          'debt_cents', d.debt, 'pilates_cents', d.pilates)
                       order by d.debt desc)
        from (select c.id, c.full_name, private.client_debt(c.id) as debt,
                     coalesce((select sum(x.price_cents) from private.pilates_due(c.id) x), 0)::int as pilates
                from public.clients c
               where exists (select 1 from public.appointments a
                              where a.client_id = c.id and a.client_pack_id is null
                                and a.status in ('arrived', 'completed'))
                  or exists (select 1 from public.client_packs cp
                              where cp.client_id = c.id and cp.cancelled_at is null)
                  or exists (select 1 from public.pilates_plans pp
                              where pp.client_id = c.id and pp.cancelled_at is null)) d
       where d.debt > 0), '[]'::jsonb));
end;
$$;

-- Vários meses (até 12): uma linha por cliente e mês, com o estado do pagamento.
create function public.pilates_months_grid(p_from date, p_to date)
returns table (client_id uuid, client_name text, month date, plan_id uuid, price_cents integer,
               product_name text, payment_id uuid, paid_cents integer, due_on date, status text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('payments.manage');
  if p_to < p_from or date_trunc('month', p_to) > date_trunc('month', p_from) + interval '11 months' then
    perform private.billing_error('range', 'Escolhe no máximo 12 meses.');
  end if;
  return query
    select m.client_id, c.full_name, m.month, m.plan_id, m.price_cents, m.product_name,
           m.payment_id, m.paid_cents, m.due_on,
           case when m.payment_id is not null then 'paid'
                when m.due_on <= private.lisbon_today() then 'due'
                else 'upcoming' end
      from private.pilates_months(null, p_from, p_to) m
      join public.clients c on c.id = m.client_id
     order by c.full_name, m.client_id, m.month;
end;
$$;

-- Pagar vários meses de uma vez: um pagamento por mês (cada um aparece na Caixa
-- com o seu mês e pode ir na mesma fatura-recibo). Valor = preço da mensalidade.
create function public.pilates_pay_months(p_client uuid, p_months date[], p_method public.payment_method,
                                          p_paid_on date, p_note text)
returns uuid[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month date;
  v_row record;
  v_ids uuid[] := '{}';
  v_id uuid;
begin
  perform private.require_permission('payments.manage');
  if coalesce(cardinality(p_months), 0) = 0 or cardinality(p_months) > 12 then
    perform private.billing_error('months', 'Escolhe de 1 a 12 meses.');
  end if;
  if p_paid_on is null or p_paid_on > private.lisbon_today() then
    perform private.billing_error('paid_on', 'A data do pagamento não pode ser no futuro.');
  end if;
  foreach v_month in array (select array_agg(distinct date_trunc('month', x)::date order by date_trunc('month', x)::date)
                              from unnest(p_months) x) loop
    select * into v_row from private.pilates_months(p_client, v_month, v_month);
    if v_row.plan_id is null then
      perform private.billing_error('no_plan', format('Sem mensalidade em %s.', to_char(v_month, 'MM/YYYY')));
    end if;
    if v_row.payment_id is not null then
      perform private.billing_error('month_paid', format('O mês %s já está pago.', to_char(v_month, 'MM/YYYY')));
    end if;
    if v_row.price_cents <= 0 then
      perform private.billing_error('amount', format('A mensalidade de %s não tem valor.', to_char(v_month, 'MM/YYYY')));
    end if;
    insert into public.manual_payments (client_id, kind, plan_id, period_month, amount_cents, method, paid_on, note)
    values (p_client, 'pilates_monthly', v_row.plan_id, v_month, v_row.price_cents, p_method, p_paid_on,
            nullif(btrim(coalesce(p_note, '')), ''))
    returning id into v_id;
    v_ids := v_ids || v_id;
  end loop;
  return v_ids;
end;
$$;

-- Portal: a mensalidade do próprio cliente (artigo, preço) e os meses à volta de hoje.
-- Sem o motivo do preço especial (nota interna).
create function public.portal_pilates_plan()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_client uuid := private.portal_pilates_client();
  v_today date := private.lisbon_today();
begin
  return jsonb_build_object(
    'plan', (select jsonb_build_object(
                      'name', coalesce(pr.name, p.classes_per_week || '×/semana'),
                      'classes_per_week', p.classes_per_week,
                      'price_cents', p.monthly_price_cents,
                      'starts_on', p.starts_on, 'ends_on', p.ends_on)
               from public.pilates_plans p
               left join public.pilates_products pr on pr.id = p.product_id
              where p.client_id = v_client and p.cancelled_at is null
                and (p.ends_on is null or p.ends_on >= v_today)
              order by p.starts_on <= v_today desc, p.starts_on desc
              limit 1),
    'next', (select jsonb_build_object(
                      'name', coalesce(pr.name, p.classes_per_week || '×/semana'),
                      'price_cents', p.monthly_price_cents, 'starts_on', p.starts_on)
               from public.pilates_plans p
               left join public.pilates_products pr on pr.id = p.product_id
              where p.client_id = v_client and p.cancelled_at is null and p.starts_on > v_today
                and exists (select 1 from public.pilates_plans q
                             where q.client_id = v_client and q.cancelled_at is null
                               and q.starts_on <= v_today)
              order by p.starts_on
              limit 1),
    'months', coalesce((
      select jsonb_agg(jsonb_build_object(
               'month', m.month, 'name', m.product_name, 'price_cents', m.price_cents,
               'status', case when m.payment_id is not null then 'paid'
                              when m.due_on <= v_today then 'due' else 'upcoming' end)
             order by m.month desc)
        from private.pilates_months(v_client, (v_today - interval '5 months')::date,
                                    (v_today + interval '1 month')::date) m), '[]'::jsonb));
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.pilates_months_grid(date, date)',
    'public.pilates_pay_months(uuid, date[], public.payment_method, date, text)',
    'public.portal_pilates_plan()'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end;
$$;

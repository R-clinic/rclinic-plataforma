-- Pilates: vários meses, pagar vários meses de uma vez, dívida do Pilates e portal.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

insert into auth.users (id, email, email_confirmed_at) values
  ('a1800000-0000-0000-0000-000000000001', 'rec@pm.pt', now()),
  ('a1800000-0000-0000-0000-000000000002', 'fis@pm.pt', now()),
  ('a1800000-0000-0000-0000-000000000003', 'aluna@pm.pt', now());
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('51800000-0000-0000-0000-000000000001', 'a1800000-0000-0000-0000-000000000001', 'Rec PM', 'RecPM', 'rec@pm.pt', 'reception'),
  ('51800000-0000-0000-0000-000000000002', 'a1800000-0000-0000-0000-000000000002', 'Fis PM', 'FisPM', 'fis@pm.pt', 'clinician');
insert into public.clients (id, full_name, email, user_id) values
  ('c1800000-0000-0000-0000-000000000001', 'Aluna Meses', 'aluna@pm.pt', 'a1800000-0000-0000-0000-000000000003'),
  ('c1800000-0000-0000-0000-000000000002', 'Aluno Mudou', null, null);

-- m0 = este mês; m_3 = há 3 meses…
create temp table d as
select (now() at time zone 'Europe/Lisbon')::date as today,
       date_trunc('month', now() at time zone 'Europe/Lisbon')::date as m0;
alter table d add column m_3 date, add column m_2 date, add column m_1 date, add column m1 date;
update d set m_3 = (m0 - interval '3 months')::date, m_2 = (m0 - interval '2 months')::date,
             m_1 = (m0 - interval '1 month')::date, m1 = (m0 + interval '1 month')::date;
grant select on d to authenticated;

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

-- Aluna Meses: 1×/semana (40 €) desde há 3 meses, sem fim.
insert into public.pilates_plans (client_id, classes_per_week, monthly_price_cents, starts_on, product_id)
select 'c1800000-0000-0000-0000-000000000001', 1, 4000, m_3,
       (select id from public.pilates_products where kind = 'monthly' and classes_per_week = 1 and is_active)
  from d;
-- Aluno Mudou: no mês passado mudou a meio do mês de 1× para 2×.
insert into public.pilates_plans (client_id, classes_per_week, monthly_price_cents, starts_on, ends_on)
select 'c1800000-0000-0000-0000-000000000002', 1, 4000, m_1, m_1 + 13 from d;
insert into public.pilates_plans (client_id, classes_per_week, monthly_price_cents, starts_on, ends_on)
select 'c1800000-0000-0000-0000-000000000002', 2, 6000, m_1 + 14, (m0 - 1) from d;

-- 1. Sem permissão de pagamentos não se vê nem se paga ---------------------------------
select pg_temp.act_as('a1800000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ select * from public.pilates_months_grid(current_date, current_date) $$, '42501', null,
  'fisioterapeuta não vê os meses');
select throws_ok($$ select public.pilates_pay_months('c1800000-0000-0000-0000-000000000001',
                     array[current_date], 'cash', current_date, null) $$, '42501', null,
  'fisioterapeuta não regista pagamentos');
reset role;

-- 2. Vários meses ---------------------------------------------------------------------
select pg_temp.act_as('a1800000-0000-0000-0000-000000000001');
set local role authenticated;
select is((select count(*)::int from public.pilates_months_grid((select m_3 from d), (select m1 from d))
            where client_id = 'c1800000-0000-0000-0000-000000000001'),
  5, 'uma linha por mês da mensalidade');
select throws_ok($$ select * from public.pilates_months_grid(current_date, current_date + 400) $$, '23514',
  'Escolhe no máximo 12 meses.', 'no máximo 12 meses');
select is((select count(*)::int || '/' || max(price_cents) from public.pilates_months_grid((select m_1 from d), (select m_1 from d))
            where client_id = 'c1800000-0000-0000-0000-000000000002'),
  '1/6000', 'mudança a meio do mês: o mês conta uma vez, com a mensalidade mais recente');

-- 3. Pagar vários meses de uma vez -----------------------------------------------------
select is(cardinality(public.pilates_pay_months('c1800000-0000-0000-0000-000000000001',
            array[(select m_3 from d), (select m_2 from d) + 10], 'mbway', (select today from d), 'dois meses')),
  2, 'dois pagamentos, um por mês');
select is((select string_agg(item_name || '|' || amount_cents || '|' || method, ', ' order by period_month)
             from public.manual_payments where client_id = 'c1800000-0000-0000-0000-000000000001'),
  'Mensalidade 1×/semana|4000|mbway, Mensalidade 1×/semana|4000|mbway', 'com o artigo e o preço da mensalidade');
select throws_ok($$ select public.pilates_pay_months('c1800000-0000-0000-0000-000000000001',
                     array[(select m_2 from d)], 'cash', current_date, null) $$, '23514', null,
  'mês já pago não se paga outra vez');
select throws_ok($$ select public.pilates_pay_months('c1800000-0000-0000-0000-000000000001',
                     array[((select m_3 from d) - interval '2 months')::date], 'cash', current_date, null) $$,
  '23514', null, 'mês sem mensalidade');
select throws_ok($$ select public.pilates_pay_months('c1800000-0000-0000-0000-000000000001',
                     array[(select m1 from d)], 'cash', current_date + 1, null) $$, '23514',
  'A data do pagamento não pode ser no futuro.', 'data no futuro não');
select is((select string_agg(status, ',' order by month)
             from public.pilates_months_grid((select m_3 from d), (select m1 from d))
            where client_id = 'c1800000-0000-0000-0000-000000000001'),
  'paid,paid,due,' || case when extract(day from (select today from d)) >= 8 then 'due' else 'upcoming' end || ',upcoming',
  'pagos, em dívida (passado o dia 8) e por pagar');
select is((select due_on from public.pilates_months_grid((select m1 from d), (select m1 from d))
            where client_id = 'c1800000-0000-0000-0000-000000000001'),
  (select m1 + 7 from d), 'dia limite: 8 do mês');

-- 4. Dívida: ficha do cliente e Caixa ---------------------------------------------------
select is(jsonb_array_length(public.client_account('c1800000-0000-0000-0000-000000000001') -> 'pilates_due'),
  case when extract(day from (select today from d)) >= 8 then 2 else 1 end, 'meses em dívida na conta do cliente');
select is((public.client_account('c1800000-0000-0000-0000-000000000001') -> 'pilates_due' -> 0 ->> 'month')::date,
  (select m_1 from d), 'o mês passado está em dívida');
select is((select (x ->> 'pilates_cents')::int from jsonb_array_elements(
             public.cash_summary(current_date, current_date) -> 'debtors') x
            where x ->> 'client_id' = 'c1800000-0000-0000-0000-000000000002'),
  6000, 'Caixa: quem deve inclui a mensalidade do Pilates (uma vez no mês da mudança)');

-- Anular um pagamento volta a pôr o mês em dívida.
select public.payment_void((select id from public.manual_payments
                             where client_id = 'c1800000-0000-0000-0000-000000000001'
                               and period_month = (select m_3 from d)), 'engano');
select is((select status from public.pilates_months_grid((select m_3 from d), (select m_3 from d))
            where client_id = 'c1800000-0000-0000-0000-000000000001'),
  'due', 'pagamento anulado → mês em dívida outra vez');
reset role;

-- Mensalidade que começa a meio do mês: o limite nunca é antes do início.
select is((select x.due_on from private.pilates_months('c1800000-0000-0000-0000-000000000002',
             (select m_1 from d), (select m_1 from d)) x), (select m_1 + 14 from d), 'limite nunca antes do início');
-- Dia limite editável.
update public.pilates_settings set monthly_due_day = 20;
select is((select x.due_on from private.pilates_months('c1800000-0000-0000-0000-000000000001',
             (select m1 from d), (select m1 from d)) x), (select m1 + 19 from d), 'dia limite mudado para 20');
update public.pilates_settings set monthly_due_day = 8;

-- 5. Portal: a aluna vê a sua mensalidade e os meses -------------------------------------
update public.portal_settings set is_open = true;
select pg_temp.act_as('a1800000-0000-0000-0000-000000000003');
set local role authenticated;
select is(public.portal_pilates_plan() -> 'plan' ->> 'name', 'Mensalidade 1×/semana', 'portal: a mensalidade');
select is((select x ->> 'status' from jsonb_array_elements(public.portal_pilates_plan() -> 'months') x
            where (x ->> 'month')::date = (select m_2 from d)),
  'paid', 'portal: mês pago');
reset role;

select * from finish();
rollback;

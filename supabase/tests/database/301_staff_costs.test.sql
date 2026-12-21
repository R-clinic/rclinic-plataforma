-- Custos da equipa e margem por especialidade: só finance.manage (administrador), histórico
-- sem apagar, um só custo em aberto por pessoa, e os números do report_margins.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

insert into auth.users (id, email) values
  ('a3010000-0000-0000-0000-000000000001', 'admin@margem.pt'),
  ('a3010000-0000-0000-0000-000000000002', 'rec@margem.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('53010000-0000-0000-0000-000000000001', 'a3010000-0000-0000-0000-000000000001', 'Admin Margem', 'AdmM', 'admin@margem.pt', 'admin'),
  ('53010000-0000-0000-0000-000000000002', 'a3010000-0000-0000-0000-000000000002', 'Rec Margem', 'RecM', 'rec@margem.pt', 'reception'),
  ('53010000-0000-0000-0000-000000000003', null, 'Fisio Margem', 'FisM', 'fis@margem.pt', 'clinician');
insert into public.services (id, discipline_id, name, duration_min, price_cents) values
  ('5e301000-0000-0000-0000-000000000001', 'physio', 'Fisio Margem', 60, 4000);
insert into public.staff_services (staff_id, service_id) values
  ('53010000-0000-0000-0000-000000000003', '5e301000-0000-0000-0000-000000000001');
insert into public.clients (id, full_name) values ('c3010000-0000-0000-0000-000000000001', 'Cliente Margem');

-- Março de 2005: 2 consultas realizadas (40 € cada, uma com 5 € de desconto) e 1 falta.
insert into public.appointments (client_id, service_id, staff_id, starts_at, ends_at, price_cents,
                                 discount_cents, status, source, allow_outside_hours, allow_overlap)
select 'c3010000-0000-0000-0000-000000000001', '5e301000-0000-0000-0000-000000000001',
       '53010000-0000-0000-0000-000000000003', t, t + interval '1 hour', 4000, d,
       s::public.appointment_status, 'staff', true, true
  from (values (timestamptz '2005-03-07 10:00+00', 0, 'completed'),
               (timestamptz '2005-03-08 10:00+00', 500, 'arrived'),
               (timestamptz '2005-03-09 10:00+00', 0, 'no_show')) v(t, d, s);

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

-- Receção: sem acesso ------------------------------------------------------------------------
select pg_temp.act_as('a3010000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ select public.staff_cost_set('53010000-0000-0000-0000-000000000003', 'monthly', 100000,
  date '2005-01-01', null) $$, '42501', null, 'receção não define custos');
select throws_ok($$ select public.report_margins(date '2005-03-01', date '2005-03-31') $$,
  '42501', null, 'receção não vê as margens');
reset role;

-- Administrador ------------------------------------------------------------------------------
select pg_temp.act_as('a3010000-0000-0000-0000-000000000001');
set local role authenticated;
select lives_ok($$ select public.staff_cost_set('53010000-0000-0000-0000-000000000003', 'monthly', 120000,
  date '2005-01-15', 'contrato') $$, 'custo mensal a partir de janeiro');
select is((select starts_on from public.staff_costs where staff_id = '53010000-0000-0000-0000-000000000003'),
  date '2005-01-01', 'começa no dia 1 do mês');
select throws_ok($$ select public.staff_cost_set('53010000-0000-0000-0000-000000000003', 'hourly', 100,
  date '2005-02-01', null) $$, '23514', null, 'tipo inválido recusado');
select throws_ok($$ select public.staff_cost_set('53010000-0000-0000-0000-000000000003', 'monthly', 0,
  date '2005-02-01', null) $$, '23514', null, 'valor zero recusado');

-- Mudar a partir de março: janeiro–fevereiro ficam com o antigo.
select lives_ok($$ select public.staff_cost_set('53010000-0000-0000-0000-000000000003', 'per_session', 1500,
  date '2005-03-01', null) $$, 'passa a pagar por sessão em março');
select results_eq(
  $$ select kind, amount_cents, starts_on, ends_on from public.staff_costs
      where staff_id = '53010000-0000-0000-0000-000000000003' and voided_at is null order by starts_on $$,
  $$ values ('monthly', 120000, date '2005-01-01', date '2005-02-01'),
            ('per_session', 1500, date '2005-03-01', null::date) $$,
  'histórico: o antigo termina no mês anterior');

-- Mudar outra vez no mesmo mês: o de março fica anulado (não se apaga).
select lives_ok($$ select public.staff_cost_set('53010000-0000-0000-0000-000000000003', 'per_session', 1800,
  date '2005-03-01', null) $$, 'corrigir o valor do mesmo mês');
select is((select count(*)::int from public.staff_costs
            where staff_id = '53010000-0000-0000-0000-000000000003' and voided_at is not null), 1,
  'o valor errado fica anulado');
select throws_ok($$ select public.staff_cost_set('53010000-0000-0000-0000-000000000003', 'monthly', 100,
  date '2005-02-01', null) $$, '23514', null, 'não se muda para antes de um custo já terminado');

update public.staff_costs set amount_cents = 1;
select is((select count(*)::int from public.staff_costs where amount_cents = 1), 0,
  'a tabela não se muda diretamente');
reset role;
select throws_ok($$ delete from public.staff_costs $$, '42501', null, 'custos não se apagam');

-- Números ------------------------------------------------------------------------------------
select pg_temp.act_as('a3010000-0000-0000-0000-000000000001');
set local role authenticated;
select results_eq(
  $$ select (w->>'appts')::int, (w->>'appt_minutes')::int, (w->>'value_cents')::int, w->>'discipline'
       from jsonb_array_elements(public.report_margins(date '2005-03-01', date '2005-03-31')->'work') w
      where w->>'staff_id' = '53010000-0000-0000-0000-000000000003' $$,
  $$ values (2, 120, 7500, 'Fisioterapia') $$,
  'trabalho: só as realizadas, com o valor do preçário menos o desconto');
select results_eq(
  $$ select c->>'kind', (c->>'amount_cents')::int
       from jsonb_array_elements(public.report_margins(date '2005-03-01', date '2005-03-31')->'costs') c
      where c->>'staff_id' = '53010000-0000-0000-0000-000000000003' $$,
  $$ values ('per_session', 1800) $$,
  'custos que apanham março (o anulado e o de janeiro–fevereiro não)');
select throws_ok($$ select public.report_margins(date '2005-03-31', date '2005-03-01') $$,
  '23514', null, 'período ao contrário recusado');

-- Parar: deixa de contar depois do mês.
select lives_ok($$ select public.staff_cost_stop('53010000-0000-0000-0000-000000000003', date '2005-06-10') $$,
  'parar em junho');
select is((select ends_on from public.staff_costs
            where staff_id = '53010000-0000-0000-0000-000000000003' and voided_at is null
              and starts_on = date '2005-03-01'), date '2005-06-01', 'termina em junho');
select throws_ok($$ select public.staff_cost_stop('53010000-0000-0000-0000-000000000003', date '2005-07-01') $$,
  '23514', null, 'sem custo em aberto');
reset role;

select * from finish();
rollback;

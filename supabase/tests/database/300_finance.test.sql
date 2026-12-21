-- Despesas e relatório financeiro: só finance.manage (administrador), só de acrescentar,
-- despesas fixas uma vez por mês, importação do contabilista e números do relatório.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

insert into auth.users (id, email) values
  ('a3000000-0000-0000-0000-000000000001', 'admin@fin.pt'),
  ('a3000000-0000-0000-0000-000000000002', 'rec@fin.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('53000000-0000-0000-0000-000000000001', 'a3000000-0000-0000-0000-000000000001', 'Admin Fin', 'AdmF', 'admin@fin.pt', 'admin'),
  ('53000000-0000-0000-0000-000000000002', 'a3000000-0000-0000-0000-000000000002', 'Rec Fin', 'RecF', 'rec@fin.pt', 'reception');
insert into public.clients (id, full_name) values ('c3000000-0000-0000-0000-000000000001', 'Cliente Fin');

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;
create temp table ids (k text primary key, id uuid);
grant all on ids to authenticated;

-- Receção: sem acesso ------------------------------------------------------------------------
select pg_temp.act_as('a3000000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ select public.expense_add(current_date, 'rent', 'Renda', 100000, null, false) $$,
  '42501', null, 'receção não regista despesas');
select throws_ok($$ select public.report_finance(current_date, current_date) $$,
  '42501', null, 'receção não vê o financeiro');
select is((select count(*)::int from public.expenses), 0, 'receção não lê despesas');
reset role;

-- Administrador ------------------------------------------------------------------------------
select pg_temp.act_as('a3000000-0000-0000-0000-000000000001');
set local role authenticated;
insert into ids select 'luz', public.expense_add(current_date, 'utilities', 'Eletricidade', 21430, 'nota', false);
select is((select amount_cents from public.expenses where id = (select id from ids where k = 'luz')), 21430,
  'despesa registada');
select throws_ok($$ select public.expense_add(current_date, 'ferias', 'X', 100, null, false) $$,
  '23514', null, 'categoria inválida recusada');
select throws_ok($$ select public.expense_add(current_date, 'rent', 'X', 0, null, false) $$,
  '23514', null, 'valor zero recusado');
update public.expenses set amount_cents = 1;
select is((select count(*)::int from public.expenses where amount_cents = 1), 0,
  'a tabela não se muda diretamente (sem política de escrita)');

-- Despesa fixa com início há 2 meses: cria 3 linhas (2 meses atrás, mês passado, este).
insert into ids select 'renda', public.expense_add(
  (date_trunc('month', now() at time zone 'Europe/Lisbon') - interval '2 months')::date + 4,
  'rent', 'Renda do espaço', 180000, null, true);
select is((select count(*)::int from public.expenses where source = 'recurring'), 3,
  'fixa: uma linha por mês até ao atual');
select is(public.expenses_sync(), 0, 'sincronizar de novo não cria nada');
select is((select min(extract(day from expense_date))::int from public.expenses where source = 'recurring'), 5,
  'no mesmo dia do mês');

-- Anular uma linha da fixa: não volta a aparecer.
select lives_ok($$ select public.expense_void((select id from public.expenses where source = 'recurring'
  order by expense_date limit 1), 'Paga noutro mês') $$, 'anular com motivo');
select is(public.expenses_sync(), 0, 'anulada não volta a ser criada');
select throws_ok($$ select public.expense_void((select id from ids where k = 'luz'), '') $$,
  '23514', null, 'anular sem motivo recusado');

-- Mudar o valor a partir deste mês: a linha deste mês passa ao valor novo.
select lives_ok($$ select public.expense_recurring_change(
  (select id from public.expense_recurring limit 1), 190000,
  date_trunc('month', now() at time zone 'Europe/Lisbon')::date) $$, 'mudar o valor da fixa');
select results_eq(
  $$ select amount_cents from public.expenses
      where source = 'recurring' and voided_at is null
        and month = date_trunc('month', now() at time zone 'Europe/Lisbon')::date $$,
  $$ values (190000) $$, 'este mês com o valor novo (o antigo anulado)');

-- Importação com substituição: anula tudo o que havia neste mês.
select lives_ok($$ select public.expenses_import(jsonb_build_array(
  jsonb_build_object('date', current_date, 'category', 'staff', 'description', '63 Gastos com o pessoal',
                     'amount_cents', 1190000),
  jsonb_build_object('date', current_date, 'category', 'rent', 'description', '6261 Rendas',
                     'amount_cents', 190000)), true) $$, 'importar do contabilista');
select results_eq(
  $$ select source, sum(amount_cents)::int from public.expenses
      where voided_at is null and month = date_trunc('month', now() at time zone 'Europe/Lisbon')::date
      group by 1 $$,
  $$ values ('import'::text, 1380000) $$, 'no mês importado só valem os números do contabilista');
select throws_ok($$ select public.expenses_import('[{"date":"2026-01-01","category":"rent","description":"x"}]', false) $$,
  '23514', null, 'linha sem valor recusada');

-- Relatório: receita (pagamentos) e despesas do mês.
reset role;
insert into public.manual_payments (client_id, kind, amount_cents, method, paid_on)
values ('c3000000-0000-0000-0000-000000000001', 'other', 250000, 'cash', current_date),
       ('c3000000-0000-0000-0000-000000000001', 'other', 99900, 'cash', current_date);
update public.manual_payments set voided_at = now(), void_reason = 'erro' where amount_cents = 99900;
select pg_temp.act_as('a3000000-0000-0000-0000-000000000001');
set local role authenticated;
select is((public.report_finance(current_date, current_date) -> 'revenue' -> 0 ->> 'amount_cents')::int, 250000,
  'receita = pagamentos não anulados');
select is((select sum((e ->> 'amount_cents')::int)::int
             from jsonb_array_elements(public.report_finance(current_date, current_date) -> 'expenses') e), 1380000,
  'despesas do período, sem as anuladas');
select throws_ok($$ select public.report_finance(current_date, current_date - 1) $$, '23514', null,
  'período invertido recusado');
reset role;
select throws_ok($$ delete from public.expenses $$, '23514', null, 'despesas não se apagam');

select * from finish();
rollback;

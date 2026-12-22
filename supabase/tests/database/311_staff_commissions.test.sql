-- Comissões (percentagem das consultas realizadas): tipo «percent» em staff_costs, de 0,01 %
-- a 100 %, com o mesmo histórico e as mesmas permissões dos outros custos.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email) values
  ('a3110000-0000-0000-0000-000000000001', 'admin@comissao.pt'),
  ('a3110000-0000-0000-0000-000000000002', 'rec@comissao.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('53110000-0000-0000-0000-000000000001', 'a3110000-0000-0000-0000-000000000001', 'Admin Comissão', 'AdmC', 'admin@comissao.pt', 'admin'),
  ('53110000-0000-0000-0000-000000000002', 'a3110000-0000-0000-0000-000000000002', 'Rec Comissão', 'RecC', 'rec@comissao.pt', 'reception'),
  ('53110000-0000-0000-0000-000000000003', null, 'Fisio Comissão', 'FisC', 'fis@comissao.pt', 'clinician');

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

select pg_temp.act_as('a3110000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ select public.staff_cost_set('53110000-0000-0000-0000-000000000003', 'percent', 4000,
  date '2005-01-01', null) $$, '42501', null, 'receção não define comissões');
reset role;

select pg_temp.act_as('a3110000-0000-0000-0000-000000000001');
set local role authenticated;
select lives_ok($$ select public.staff_cost_set('53110000-0000-0000-0000-000000000003', 'percent', 4000,
  date '2005-01-01', null) $$, 'comissão de 40 % a partir de janeiro');
select throws_ok($$ select public.staff_cost_set('53110000-0000-0000-0000-000000000003', 'percent', 10001,
  date '2005-03-01', null) $$, '23514', null, 'mais de 100 % recusado');
select is((select count(*)::int from public.staff_costs
            where staff_id = '53110000-0000-0000-0000-000000000003'), 1,
  'a recusa não mexe no custo em aberto');
select lives_ok($$ select public.staff_cost_set('53110000-0000-0000-0000-000000000003', 'percent', 10000,
  date '2005-03-01', null) $$, '100 % aceite (a partir de março)');
-- Passa de comissão para mensal: o histórico fica.
select lives_ok($$ select public.staff_cost_set('53110000-0000-0000-0000-000000000003', 'monthly', 150000,
  date '2005-05-01', null) $$, 'passa a mensal em maio');
select results_eq(
  $$ select c->>'kind', (c->>'amount_cents')::int, c->>'starts_on', c->>'ends_on'
       from jsonb_array_elements(public.report_margins(date '2005-01-01', date '2005-12-31')->'costs') c
      where c->>'staff_id' = '53110000-0000-0000-0000-000000000003'
      order by c->>'starts_on' $$,
  $$ values ('percent', 4000, '2005-01-01', '2005-02-01'),
            ('percent', 10000, '2005-03-01', '2005-04-01'),
            ('monthly', 150000, '2005-05-01', null::text) $$,
  'report_margins devolve as comissões com o histórico');
reset role;

select throws_ok($$ insert into public.staff_costs (staff_id, kind, amount_cents, starts_on)
  values ('53110000-0000-0000-0000-000000000003', 'percent', 20000, date '2010-01-01') $$,
  '23514', null, 'a tabela também recusa mais de 100 %');

select * from finish();
rollback;

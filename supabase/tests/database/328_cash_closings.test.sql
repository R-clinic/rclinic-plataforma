-- Fecho de caixa do dia: diferença = contado − (fundo + dinheiro registado); diferença exige motivo;
-- só payments.manage fecha; só de acrescentar; fundo sugerido = o que ficou no último fecho.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email) values
  ('a3280000-0000-0000-0000-000000000001', 'rec@fecho.pt'),
  ('a3280000-0000-0000-0000-000000000002', 'fis@fecho.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('53280000-0000-0000-0000-000000000001', 'a3280000-0000-0000-0000-000000000001', 'Rita Fecho', 'Rita', 'rec@fecho.pt', 'reception'),
  ('53280000-0000-0000-0000-000000000002', 'a3280000-0000-0000-0000-000000000002', 'Filipe Fecho', 'Filipe', 'fis@fecho.pt', 'clinician');
insert into public.clients (id, full_name) values ('c3280000-0000-0000-0000-00000000000a', 'Ana Fecho');
-- Dia de teste longe dos dados de exemplo: 2 em dinheiro (35 € + 20 €), 1 MB WAY, 1 anulado em dinheiro.
insert into public.manual_payments (id, client_id, kind, amount_cents, method, paid_on) values
  ('93280000-0000-0000-0000-000000000001', 'c3280000-0000-0000-0000-00000000000a', 'other', 3500, 'cash', '2020-01-15'),
  ('93280000-0000-0000-0000-000000000002', 'c3280000-0000-0000-0000-00000000000a', 'other', 2000, 'cash', '2020-01-15'),
  ('93280000-0000-0000-0000-000000000003', 'c3280000-0000-0000-0000-00000000000a', 'other', 4000, 'mbway', '2020-01-15'),
  ('93280000-0000-0000-0000-000000000004', 'c3280000-0000-0000-0000-00000000000a', 'other', 999, 'cash', '2020-01-15');
update public.manual_payments set voided_at = now(), void_reason = 'engano'
 where id = '93280000-0000-0000-0000-000000000004';

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

-- Profissional sem payments.manage: nem fecha nem lê.
select pg_temp.act_as('a3280000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ select public.cash_close('2020-01-15', 5000, 10500, 5000, null) $$, '42501', null,
  'sem payments.manage não fecha');
select throws_ok($$ select public.cash_closing_info('2020-01-15') $$, '42501', null, 'nem lê');
select is_empty($$ select * from public.cash_closings $$, 'nem vê a tabela');
reset role;

select pg_temp.act_as('a3280000-0000-0000-0000-000000000001');
set local role authenticated;
select is((public.cash_closing_info('2020-01-15') ->> 'cash_in')::int, 5500, 'dinheiro do dia sem o anulado');
select is((public.cash_closing_info('2020-01-15') -> 'totals' ->> 'mbway')::int, 4000, 'totais por forma');
select throws_ok($$ select public.cash_close('2020-01-15', 5000, 10000, 5000, null) $$, '23514', null,
  'diferença sem motivo é recusada');
select throws_ok($$ select public.cash_close('2020-01-15', 5000, 10500, 20000, null) $$, '23514', null,
  'não pode ficar mais do que o contado');
select throws_ok(format('select public.cash_close(%L, 0, 0, 0, null)', current_date + 2), '23514', null,
  'dias futuros não');
select lives_ok($$ select public.cash_close('2020-01-15', 5000, 10500, 5000, null) $$, 'certo: sem motivo');
select is((select difference_cents from public.cash_closings where day = '2020-01-15'), 0, 'diferença zero');
select lives_ok($$ select public.cash_close('2020-01-15', 5000, 10000, 4000, 'Troco mal dado') $$,
  'com diferença e motivo');
select is((public.cash_closing_info('2020-01-15') -> 'closings' -> 0 ->> 'difference')::int, -500,
  'o fecho mais recente vem primeiro, com a diferença');
select is((public.cash_closing_info('2020-01-16') ->> 'suggested_opening')::int, 4000,
  'fundo do dia seguinte = o que ficou na caixa');
reset role;

select throws_ok($$ update public.cash_closings set reason = 'x' $$, '23514', null, 'só de acrescentar');

select * from finish();

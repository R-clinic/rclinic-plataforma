-- Fase 3B: packs (sessões, serviços, prazo), pagamentos de marcações, estado da fatura,
-- dívida e caixa; só quem regista pagamentos vê o dinheiro.
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

insert into auth.users (id, email) values
  ('a1500000-0000-0000-0000-000000000001', 'adm@caixa.pt'),
  ('a1500000-0000-0000-0000-000000000002', 'rec@caixa.pt'),
  ('a1500000-0000-0000-0000-000000000003', 'pro@caixa.pt'),
  ('a1500000-0000-0000-0000-000000000004', 'cli@caixa.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('51500000-0000-0000-0000-000000000001', 'a1500000-0000-0000-0000-000000000001', 'Adm Caixa', 'AdmC', 'adm@caixa.pt', 'admin'),
  ('51500000-0000-0000-0000-000000000002', 'a1500000-0000-0000-0000-000000000002', 'Rec Caixa', 'RecC', 'rec@caixa.pt', 'reception'),
  ('51500000-0000-0000-0000-000000000003', 'a1500000-0000-0000-0000-000000000003', 'Pro Caixa', 'ProC', 'pro@caixa.pt', 'clinician');
insert into public.services (id, discipline_id, name, duration_min, price_cents) values
  ('5e150000-0000-0000-0000-000000000001', 'physio', 'Fisio Caixa', 60, 4000),
  ('5e150000-0000-0000-0000-000000000002', 'physio', 'Pressoterapia Caixa', 30, 2000);
insert into public.staff_services (staff_id, service_id) values
  ('51500000-0000-0000-0000-000000000003', '5e150000-0000-0000-0000-000000000001'),
  ('51500000-0000-0000-0000-000000000003', '5e150000-0000-0000-0000-000000000002');
insert into public.clients (id, full_name, user_id) values
  ('c1500000-0000-0000-0000-000000000001', 'Cliente Caixa', 'a1500000-0000-0000-0000-000000000004'),
  ('c1500000-0000-0000-0000-000000000002', 'Outro Caixa', null);

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;
create function pg_temp.book(p_day text, p_hour int, p_service uuid, p_pack uuid,
                             p_client uuid default 'c1500000-0000-0000-0000-000000000001')
returns uuid language sql as $$
  insert into public.appointments (client_id, service_id, staff_id, starts_at, ends_at, price_cents,
                                   client_pack_id, allow_outside_hours, allow_overlap)
  values (p_client, p_service, '51500000-0000-0000-0000-000000000003',
          (p_day || ' ' || p_hour || ':00')::timestamp at time zone 'Europe/Lisbon',
          (p_day || ' ' || p_hour || ':30')::timestamp at time zone 'Europe/Lisbon',
          4000, p_pack, true, true)
  returning id;
$$;
grant execute on function pg_temp.book(text, int, uuid, uuid, uuid) to authenticated;
create table pg_temp.ids (k text primary key, v uuid);
grant all on pg_temp.ids to authenticated;

-- O administrador cria o pack (3 sessões de fisioterapia, 100 €, 30 dias).
select pg_temp.act_as('a1500000-0000-0000-0000-000000000001');
set local role authenticated;
insert into pg_temp.ids values ('type', public.pack_type_save(null, 'Pack 3 fisio', 3::smallint, 10000,
  30::smallint, true, array['5e150000-0000-0000-0000-000000000001']::uuid[]));
select is((select count(*)::int from public.pack_type_services
            where pack_type_id = (select v from pg_temp.ids where k = 'type')), 1, 'pack com um serviço');
reset role;

select pg_temp.act_as('a1500000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ select public.pack_type_save(null, 'Pack rec', 1::smallint, 100, null, true,
  array['5e150000-0000-0000-0000-000000000001']::uuid[]) $$, '42501', null, 'a receção não cria tipos de pack');

-- Venda: o prazo conta a partir do início.
insert into pg_temp.ids values ('pack', public.pack_sell('c1500000-0000-0000-0000-000000000001',
  (select v from pg_temp.ids where k = 'type'), '2031-04-01'));
select is((select expires_on from public.client_packs where id = (select v from pg_temp.ids where k = 'pack')),
  '2031-05-01'::date, 'prazo de 30 dias');

-- Três sessões gastam o pack; a quarta é recusada.
insert into pg_temp.ids values ('a1', pg_temp.book('2031-04-07', 9, '5e150000-0000-0000-0000-000000000001',
  (select v from pg_temp.ids where k = 'pack')));
select pg_temp.book('2031-04-08', 9, '5e150000-0000-0000-0000-000000000001', (select v from pg_temp.ids where k = 'pack'));
select pg_temp.book('2031-04-09', 9, '5e150000-0000-0000-0000-000000000001', (select v from pg_temp.ids where k = 'pack'));
select throws_ok($$ select pg_temp.book('2031-04-10', 9, '5e150000-0000-0000-0000-000000000001',
  (select v from pg_temp.ids where k = 'pack')) $$, '23514', 'Este pack já não tem sessões.', 'pack sem sessões');
-- Cancelar uma marcação liberta a sessão.
update public.appointments set status = 'cancelled_on_time', cancelled_at = now()
 where id = (select v from pg_temp.ids where k = 'a1');
select lives_ok($$ select pg_temp.book('2031-04-10', 9, '5e150000-0000-0000-0000-000000000001',
  (select v from pg_temp.ids where k = 'pack')) $$, 'cancelar devolve a sessão');
select throws_ok($$ select pg_temp.book('2031-04-11', 9, '5e150000-0000-0000-0000-000000000002',
  (select v from pg_temp.ids where k = 'pack')) $$, '23514', 'Este pack não inclui este serviço.', 'serviço fora do pack');
select throws_ok($$ select pg_temp.book('2031-05-05', 9, '5e150000-0000-0000-0000-000000000001',
  (select v from pg_temp.ids where k = 'pack')) $$, '23514', null, 'depois do prazo');
select throws_ok($$ select pg_temp.book('2031-04-12', 9, '5e150000-0000-0000-0000-000000000001',
  (select v from pg_temp.ids where k = 'pack'), 'c1500000-0000-0000-0000-000000000002') $$, '23514', null,
  'pack de outro cliente');
-- Prolongar com motivo.
select lives_ok($$ select public.pack_extend((select v from pg_temp.ids where k = 'pack'), '2031-06-01',
  'Esteve doente') $$, 'prolongar com motivo');
select is((select count(*)::int from public.client_pack_changes), 1, 'prolongamento registado');

-- Marcação feita sem pack nem pagamento → dívida; pack por pagar → dívida.
insert into pg_temp.ids values ('a2', pg_temp.book('2031-04-14', 10, '5e150000-0000-0000-0000-000000000002', null));
update public.appointments set status = 'completed' where id = (select v from pg_temp.ids where k = 'a2');
select is((public.client_account('c1500000-0000-0000-0000-000000000001') -> 'unpaid' -> 0 ->> 'due_cents')::int,
  4000, 'marcação concluída fica em dívida');
select is((public.appointment_billing((select v from pg_temp.ids where k = 'a2')) ->> 'client_debt_cents')::int,
  14000, 'dívida total = marcação + pack por pagar');

-- Pagar a marcação.
insert into pg_temp.ids values ('p1', null);
with p as (
  insert into public.manual_payments (client_id, kind, appointment_id, amount_cents, method, paid_on)
  values ('c1500000-0000-0000-0000-000000000001', 'appointment', (select v from pg_temp.ids where k = 'a2'), 4000, 'mbway',
          '2031-04-14')
  returning id)
update pg_temp.ids set v = (select id from p) where k = 'p1';
select is(jsonb_array_length(public.client_account('c1500000-0000-0000-0000-000000000001') -> 'unpaid'), 0,
  'paga: sai da dívida');
select throws_ok($$ insert into public.manual_payments (client_id, kind, appointment_id, amount_cents, method)
  values ('c1500000-0000-0000-0000-000000000002', 'appointment', (select v from pg_temp.ids where k = 'a2'), 100, 'cash') $$,
  '23514', 'A marcação não é deste cliente.', 'pagamento de marcação de outro cliente');
update public.manual_payments set amount_cents = 1 where id = (select v from pg_temp.ids where k = 'p1');
select is((select amount_cents from public.manual_payments where id = (select v from pg_temp.ids where k = 'p1')),
  4000, 'pagamentos não se alteram (só se anulam)');

-- Estado da fatura: por faturar → com NIF; corrigir anulando → consumidor final.
select is(public.client_account('c1500000-0000-0000-0000-000000000001') -> 'payments' -> 0 ->> 'state', 'pending',
  'começa por faturar');
select lives_ok($$ select public.payment_set_invoice((select v from pg_temp.ids where k = 'p1'), 'FR 2031/1',
  '2031-04-14', '123456789') $$, 'registar a fatura com NIF');
select is(public.client_account('c1500000-0000-0000-0000-000000000001') -> 'payments' -> 0 ->> 'state', 'nif',
  'faturado com NIF');
select throws_ok($$ select public.payment_set_invoice((select v from pg_temp.ids where k = 'p1'), 'FR 2031/2',
  null, null) $$, '23514', null, 'só uma fatura ativa por pagamento');
select lives_ok($$ select public.payment_invoice_void((select id from public.payment_invoices
  where payment_id = (select v from pg_temp.ids where k = 'p1')), 'NIF errado') $$, 'anular a fatura');
select lives_ok($$ select public.payment_set_invoice((select v from pg_temp.ids where k = 'p1'), 'FR 2031/3',
  null, null) $$, 'nova fatura a consumidor final');
select is((select jsonb_agg(t) from jsonb_array_elements(
            public.cash_summary('2031-04-01', '2031-04-30') -> 'totals') t
           where t ->> 'state' = 'final' and t ->> 'method' = 'mbway') -> 0 ->> 'amount_cents',
  '4000', 'caixa: total a consumidor final');
select is(jsonb_array_length(public.cash_summary('2031-01-01', '2031-12-31') -> 'debtors'), 1,
  'caixa: quem deve (o pack)');
reset role;

-- Um profissional sem "registar pagamentos" não vê o dinheiro.
select pg_temp.act_as('a1500000-0000-0000-0000-000000000003');
set local role authenticated;
select throws_ok($$ select public.client_account('c1500000-0000-0000-0000-000000000001') $$, '42501', null,
  'profissional não vê a conta');
select throws_ok($$ select public.cash_summary(current_date, current_date) $$, '42501', null,
  'profissional não vê a caixa');
reset role;

-- O cliente vê os seus packs no portal.
select pg_temp.act_as('a1500000-0000-0000-0000-000000000004');
set local role authenticated;
select is((public.portal_packs() -> 0 ->> 'remaining')::int, 0, 'portal: sessões que restam');
reset role;

select * from finish();
rollback;

-- Pagamentos online (parte A): interruptores, o que o cliente pode pagar, um pagamento em
-- curso guarda as linhas, confirmação só pelo servidor (recebimentos + fatura), pagamento
-- a mais fica para rever, pedido de pagamento por email com link que não mostra nomes.
begin;
create extension if not exists pgtap with schema extensions;
select plan(35);

insert into auth.users (id, email) values
  ('a2800000-0000-0000-0000-000000000001', 'rec@online.pt'),
  ('a2800000-0000-0000-0000-000000000002', 'pro@online.pt'),
  ('a2800000-0000-0000-0000-000000000003', 'cliente@online.pt'),
  ('a2800000-0000-0000-0000-000000000004', 'outro@online.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('52800000-0000-0000-0000-000000000001', 'a2800000-0000-0000-0000-000000000001', 'Rec Online', 'RecO', 'rec@online.pt', 'reception'),
  ('52800000-0000-0000-0000-000000000002', 'a2800000-0000-0000-0000-000000000002', 'Pro Online', 'ProO', 'pro@online.pt', 'clinician');
insert into public.services (id, discipline_id, name, duration_min, price_cents) values
  ('5e280000-0000-0000-0000-000000000001', 'physio', 'Fisio Online', 60, 3000);
insert into public.clients (id, full_name, nif, email, user_id) values
  ('c2800000-0000-0000-0000-000000000001', 'Ana Online', '123456789', 'cliente@online.pt',
   'a2800000-0000-0000-0000-000000000003'),
  ('c2800000-0000-0000-0000-000000000002', 'Outro Online', null, 'outro@online.pt',
   'a2800000-0000-0000-0000-000000000004');
insert into public.pack_types (id, name, sessions, price_cents) values
  ('7a280000-0000-0000-0000-000000000001', 'Pack 10 Online', 10, 35000);
insert into public.staff_services (staff_id, service_id) values
  ('52800000-0000-0000-0000-000000000002', '5e280000-0000-0000-0000-000000000001');
insert into public.client_packs (id, client_id, pack_type_id, name, sessions_total, price_cents) values
  ('cb280000-0000-0000-0000-000000000001', 'c2800000-0000-0000-0000-000000000001',
   '7a280000-0000-0000-0000-000000000001', 'Pack 10 Online', 10, 35000);
insert into public.appointments (id, client_id, service_id, staff_id, starts_at, ends_at, price_cents,
                                 status, allow_outside_hours, allow_overlap) values
  ('ab280000-0000-0000-0000-000000000001', 'c2800000-0000-0000-0000-000000000001', '5e280000-0000-0000-0000-000000000001',
   '52800000-0000-0000-0000-000000000002',
   ((current_date - 2)::text || ' 10:00')::timestamp at time zone 'Europe/Lisbon',
   ((current_date - 2)::text || ' 11:00')::timestamp at time zone 'Europe/Lisbon', 4000, 'completed', true, true);
-- Pilates: mensalidade desde o mês passado (2 meses por pagar até agora + o próximo).
insert into public.pilates_plans (client_id, classes_per_week, monthly_price_cents, starts_on)
values ('c2800000-0000-0000-0000-000000000001', 2, 6000,
        (date_trunc('month', private.lisbon_today()) - interval '1 month')::date);

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;
create table pg_temp.r (k text primary key, v jsonb);
grant all on pg_temp.r to authenticated, anon, service_role;

-- 1. Tudo desligado por omissão ---------------------------------------------------------------
select pg_temp.act_as('a2800000-0000-0000-0000-000000000003');
set local role authenticated;
select is(public.portal_online_payments_open(), false, 'por omissão os pagamentos online estão desligados');
select is(public.portal_payables() -> 'lines', '[]'::jsonb, 'desligados: nada aparece por pagar');
select throws_ok($$ select public.portal_payment_start(array['x'], 'mbway', 'teste') $$,
  '23514', 'Os pagamentos online não estão disponíveis.', 'desligados: não se paga');
reset role;

-- 2. Só billing.manage muda as definições ------------------------------------------------------
select pg_temp.act_as('a2800000-0000-0000-0000-000000000001');
set local role authenticated;
update public.online_payment_settings set allow_pilates = true;
reset role;
select is((select allow_pilates from public.online_payment_settings), false,
  'a receção não liga os pagamentos online (só quem gere a faturação)');
update public.online_payment_settings set allow_pilates = true, allow_packs = true;

-- 3. O que o cliente vê ------------------------------------------------------------------------
select pg_temp.act_as('a2800000-0000-0000-0000-000000000003');
set local role authenticated;
insert into pg_temp.r values ('p1', public.portal_payables());
reset role;
select is((select jsonb_array_length(v -> 'lines') from pg_temp.r where k = 'p1'), 4,
  'Pilates (mês passado, este e o próximo) + pack; a consulta em dívida não (desligada)');
select ok((select v -> 'lines' @> '[{"kind":"pack","amount_cents":35000,"label":"Pack 10 Online"}]' from pg_temp.r where k = 'p1'),
  'o pack aparece com o valor que falta');
select ok((select v -> 'lines' @> '[{"kind":"pilates","amount_cents":6000,"overdue":true}]' from pg_temp.r where k = 'p1'),
  'a mensalidade do mês passado está em atraso');
select ok((select bool_and(l ->> 'label' ~ '^Pilates .* — [a-zç]+ de [0-9]{4}$') from pg_temp.r, jsonb_array_elements(v -> 'lines') l
            where k = 'p1' and l ->> 'kind' = 'pilates'),
  'a mensalidade diz o mês por extenso');

update public.online_payment_settings set allow_debts = true;
select pg_temp.act_as('a2800000-0000-0000-0000-000000000003');
set local role authenticated;
insert into pg_temp.r values ('p2', public.portal_payables());
reset role;
select ok((select v -> 'lines' @> '[{"kind":"appointment","amount_cents":4000}]' from pg_temp.r where k = 'p2'),
  'com as dívidas ligadas, a consulta feita por pagar aparece');

-- 4. Começar um pagamento ---------------------------------------------------------------------
select pg_temp.act_as('a2800000-0000-0000-0000-000000000003');
set local role authenticated;
select throws_ok($$ select public.portal_payment_start(array['p:cb280000-0000-0000-0000-000000000009'], 'mbway', 'teste') $$,
  '23514', null, 'não paga o que não existe');
select throws_ok($$ select public.portal_payment_start(array['p:cb280000-0000-0000-0000-000000000001'], 'dinheiro', 'teste') $$,
  '23514', 'Escolha MB WAY ou referência Multibanco.', 'só MB WAY ou referência');
insert into pg_temp.r values ('s1', public.portal_payment_start(
  array['p:cb280000-0000-0000-0000-000000000001', 'a:ab280000-0000-0000-0000-000000000001'], 'mb_reference', 'teste'));
insert into pg_temp.r values ('p3', public.portal_payables());
select throws_ok($$ select public.portal_payment_start(array['p:cb280000-0000-0000-0000-000000000001'], 'mbway', 'teste') $$,
  '23514', null, 'o que está num pagamento em curso não entra noutro');
reset role;
select is((select (v ->> 'amount_cents')::int from pg_temp.r where k = 's1'), 39000, 'o total é calculado pela BD');
select is((select jsonb_array_length(v -> 'lines') from pg_temp.r where k = 'p3'), 3,
  'o pack e a consulta deixam de aparecer por pagar enquanto o pagamento está em curso');
select ok((select (v ->> 'expires_at')::timestamptz > now() + interval '2 days' from pg_temp.r where k = 's1'),
  'a referência Multibanco vale os dias das Definições (3)');

-- O cliente não confirma o próprio pagamento; outro cliente não o vê.
select pg_temp.act_as('a2800000-0000-0000-0000-000000000003');
set local role authenticated;
select throws_ok(format('select public.online_payment_confirm(%L, null)', (select v ->> 'id' from pg_temp.r where k = 's1')),
  '42501', null, 'só o servidor confirma um pagamento');
reset role;
select pg_temp.act_as('a2800000-0000-0000-0000-000000000004');
set local role authenticated;
select is(public.portal_online_payment((select (v ->> 'id')::uuid from pg_temp.r where k = 's1')), null,
  'outro cliente não vê o pagamento');
reset role;

-- 5. Confirmação (servidor) ------------------------------------------------------------------
update public.invoicing_settings set moloni_enabled = true;
set local role service_role;
insert into pg_temp.r values ('c1', public.online_payment_confirm((select (v ->> 'id')::uuid from pg_temp.r where k = 's1'), 'REF-1'));
insert into pg_temp.r values ('c2', public.online_payment_confirm((select (v ->> 'id')::uuid from pg_temp.r where k = 's1'), 'REF-1'));
reset role;
select is((select status from public.online_payments where id = (select (v ->> 'id')::uuid from pg_temp.r where k = 's1')),
  'paid', 'fica pago');
select is((select count(*)::int from public.manual_payments where online_payment_id = (select (v ->> 'id')::uuid from pg_temp.r where k = 's1')),
  2, 'cria um recebimento por linha (pack e consulta)');
select is((select method::text from public.manual_payments where client_pack_id = 'cb280000-0000-0000-0000-000000000001'),
  'mb_reference', 'com a forma de pagamento "referência Multibanco"');
select is(private.pack_paid('cb280000-0000-0000-0000-000000000001'), 35000, 'o pack fica pago');
select is(private.appointment_due('ab280000-0000-0000-0000-000000000001'), 0, 'a consulta deixa de estar em dívida');
select is((select v ->> 'already' from pg_temp.r where k = 'c2'), 'true', 'confirmar duas vezes não paga duas vezes');
select is((select nif || '|' || delivery || '|' || total_cents from public.invoice_jobs
            where id = (select (v ->> 'job')::uuid from pg_temp.r where k = 'c1')),
  '123456789|email|39000', 'pede a fatura-recibo no Moloni com o NIF da ficha, por email');

-- 6. Pago a mais: fica para rever ------------------------------------------------------------
select pg_temp.act_as('a2800000-0000-0000-0000-000000000003');
set local role authenticated;
insert into pg_temp.r values ('s2', public.portal_payment_start(
  array[(select l ->> 'key' from pg_temp.r, jsonb_array_elements(v -> 'lines') l where k = 'p3' and l ->> 'kind' = 'pilates' limit 1)],
  'mbway', 'teste'));
reset role;
-- Entretanto a receção recebe esse mês.
insert into public.manual_payments (client_id, kind, plan_id, period_month, amount_cents, method)
select 'c2800000-0000-0000-0000-000000000001', 'pilates_monthly', (l ->> 'plan_id')::uuid, (l ->> 'month')::date, 6000, 'cash'
  from public.online_payments op, jsonb_array_elements(op.lines) l
 where op.id = (select (v ->> 'id')::uuid from pg_temp.r where k = 's2');
set local role service_role;
insert into pg_temp.r values ('c3', public.online_payment_confirm((select (v ->> 'id')::uuid from pg_temp.r where k = 's2'), 'REF-2'));
reset role;
select is((select v ->> 'needs_review' from pg_temp.r where k = 'c3'), 'true', 'mês já pago: o pagamento fica para rever');
select is((select kind::text || '|' || amount_cents from public.manual_payments
            where online_payment_id = (select (v ->> 'id')::uuid from pg_temp.r where k = 's2')),
  'other|6000', 'o dinheiro fica registado como "Outro" (nunca se perde)');

-- 7. Pedido de pagamento por email (receção) -------------------------------------------------
select pg_temp.act_as('a2800000-0000-0000-0000-000000000001');
set local role authenticated;
select throws_ok($$ select public.payment_request_create('c2800000-0000-0000-0000-000000000001', array['x']) $$,
  '23514', null, 'pedidos desligados: não se criam');
reset role;
update public.online_payment_settings set allow_requests = true;
select pg_temp.act_as('a2800000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ select public.client_payables_staff('c2800000-0000-0000-0000-000000000001') $$,
  '42501', null, 'o profissional não pede pagamentos');
reset role;
select pg_temp.act_as('a2800000-0000-0000-0000-000000000001');
set local role authenticated;
insert into pg_temp.r values ('st', public.client_payables_staff('c2800000-0000-0000-0000-000000000001'));
insert into pg_temp.r values ('rq', public.payment_request_create('c2800000-0000-0000-0000-000000000001',
  array[(select l ->> 'key' from pg_temp.r, jsonb_array_elements(v -> 'lines') l where k = 'st' limit 1)]));
select throws_ok($$ select code from public.payment_requests $$, '42501', null,
  'a equipa não lê os códigos dos links pela tabela');
reset role;
select is((select length(v ->> 'code') from pg_temp.r where k = 'rq'), 36, 'o link tem um código comprido e aleatório');

set local role anon;
insert into pg_temp.r values ('view', public.payment_request_view((select v ->> 'code' from pg_temp.r where k = 'rq')));
select is(public.payment_request_view('000000000000000000000000000000000000'), null, 'código errado não mostra nada');
insert into pg_temp.r values ('s3', public.payment_request_start((select v ->> 'code' from pg_temp.r where k = 'rq'), 'mbway', 'teste'));
reset role;
select is((select v ->> 'status' from pg_temp.r where k = 'view'), 'open', 'o link abre sem entrar');
select ok((select not (v ? 'client_name') and not (v ? 'lines') from pg_temp.r where k = 'view'),
  'o link não mostra o nome do cliente nem o que se paga');
set local role service_role;
select lives_ok(format('select public.online_payment_confirm(%L, null)', (select v ->> 'id' from pg_temp.r where k = 's3')),
  'o servidor confirma o pagamento do link');
reset role;
select is((select status from public.payment_requests where id = (select (v ->> 'id')::uuid from pg_temp.r where k = 'rq')),
  'paid', 'o pedido fica pago');

select * from finish();
rollback;

-- Venda rápida a partir da agenda: contexto (marcações por pagar, serviços, packs, NIF) e
-- registo numa transação (pagamentos, pack vendido, dívida, pedido da fatura no Moloni).
begin;
create extension if not exists pgtap with schema extensions;
select plan(28);

insert into auth.users (id, email) values
  ('a2000000-0000-0000-0000-000000000001', 'rec@venda.pt'),
  ('a2000000-0000-0000-0000-000000000002', 'pro@venda.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('52000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001', 'Rec Venda', 'RecV', 'rec@venda.pt', 'reception'),
  ('52000000-0000-0000-0000-000000000002', 'a2000000-0000-0000-0000-000000000002', 'Pro Venda', 'ProV', 'pro@venda.pt', 'clinician');
insert into public.services (id, discipline_id, name, duration_min, price_cents) values
  ('5e200000-0000-0000-0000-000000000001', 'physio', 'Fisio Venda', 60, 3000),
  ('5e200000-0000-0000-0000-000000000002', 'physio', 'Pressoterapia Venda', 30, 2000);
insert into public.staff_services (staff_id, service_id) values
  ('52000000-0000-0000-0000-000000000002', '5e200000-0000-0000-0000-000000000001');
insert into public.clients (id, full_name, nif) values
  ('c2000000-0000-0000-0000-000000000001', 'Rosa Venda', '123456789'),
  ('c2000000-0000-0000-0000-000000000002', 'Outra Venda', null);
insert into public.pack_types (id, name, sessions, price_cents) values
  ('7a200000-0000-0000-0000-000000000001', 'Pack 5 Venda', 5, 14000);

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;
-- Ontem às 10h (feita, por pagar), amanhã às 10h (aberta na janela: pagamento adiantado).
insert into public.appointments (id, client_id, service_id, staff_id, starts_at, ends_at, price_cents,
                                 status, allow_outside_hours, allow_overlap) values
  ('ab200000-0000-0000-0000-000000000001', 'c2000000-0000-0000-0000-000000000001', '5e200000-0000-0000-0000-000000000001',
   '52000000-0000-0000-0000-000000000002',
   ((current_date - 1)::text || ' 10:00')::timestamp at time zone 'Europe/Lisbon',
   ((current_date - 1)::text || ' 11:00')::timestamp at time zone 'Europe/Lisbon', 3000, 'completed', true, true),
  ('ab200000-0000-0000-0000-000000000002', 'c2000000-0000-0000-0000-000000000001', '5e200000-0000-0000-0000-000000000001',
   '52000000-0000-0000-0000-000000000002',
   ((current_date + 1)::text || ' 10:00')::timestamp at time zone 'Europe/Lisbon',
   ((current_date + 1)::text || ' 11:00')::timestamp at time zone 'Europe/Lisbon', 3000, 'confirmed', true, true);
create table pg_temp.r (k text primary key, v jsonb);
grant all on pg_temp.r to authenticated;

-- 1. Só quem regista pagamentos ----------------------------------------------------------
select pg_temp.act_as('a2000000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ select public.sale_context('c2000000-0000-0000-0000-000000000001', null) $$,
  '42501', null, 'o profissional não abre a caixa');
select throws_ok($$ select public.sale_checkout('c2000000-0000-0000-0000-000000000001',
  '[{"kind":"other","note":"Teste","amount_cents":100}]', 'cash', null, false, null) $$,
  '42501', null, 'o profissional não regista vendas');
reset role;

-- 2. Contexto -------------------------------------------------------------------------------
select pg_temp.act_as('a2000000-0000-0000-0000-000000000001');
set local role authenticated;
insert into pg_temp.r values ('ctx', public.sale_context('c2000000-0000-0000-0000-000000000001', null));
insert into pg_temp.r values ('ctx2', public.sale_context('c2000000-0000-0000-0000-000000000001',
                                                          'ab200000-0000-0000-0000-000000000002'));
reset role;
select is((select v #>> '{client,nif}' from pg_temp.r where k = 'ctx'), '123456789', 'traz o NIF da ficha');
select is((select v #>> '{client,invoice_nif}' || '|' || (v #>> '{client,has_email}') from pg_temp.r where k = 'ctx'),
  '123456789|false', 'diz qual o NIF que vai na fatura e se há email (sem mostrar o endereço)');
select is((select jsonb_array_length(v -> 'due') from pg_temp.r where k = 'ctx'), 1,
  'só a marcação de ontem está por pagar (a de amanhã não)');
select is((select v #>> '{due,0,due_cents}' from pg_temp.r where k = 'ctx'), '3000', 'falta pagar 30 €');
select is((select jsonb_array_length(v -> 'due') from pg_temp.r where k = 'ctx2'), 2,
  'aberta a partir da marcação de amanhã: entra também (pagamento adiantado)');
select ok((select v -> 'services' @> '[{"name":"Pressoterapia Venda","price_cents":2000}]' from pg_temp.r where k = 'ctx'),
  'lista os serviços com preço');
select ok((select v -> 'packs' @> '[{"name":"Pack 5 Venda","price_cents":14000}]' from pg_temp.r where k = 'ctx'),
  'lista os packs');

-- 3. Regras ----------------------------------------------------------------------------------
select pg_temp.act_as('a2000000-0000-0000-0000-000000000001');
set local role authenticated;
select throws_ok($$ select public.sale_checkout('c2000000-0000-0000-0000-000000000001',
  '[{"kind":"appointment","appointment_id":"ab200000-0000-0000-0000-000000000001","amount_cents":3500}]',
  'cash', null, false, null) $$, '23514', 'O valor não pode passar o que falta pagar da marcação.', 'não paga mais do que falta');
select throws_ok($$ select public.sale_checkout('c2000000-0000-0000-0000-000000000002',
  '[{"kind":"appointment","appointment_id":"ab200000-0000-0000-0000-000000000001","amount_cents":3000}]',
  'cash', null, false, null) $$, '23514', 'Marcação não encontrada ou cancelada.', 'marcação de outro cliente não');
select throws_ok($$ select public.sale_checkout('c2000000-0000-0000-0000-000000000001',
  '[{"kind":"other","note":"Creme","amount_cents":1500}]', 'debt', null, false, null) $$,
  '23514', 'Só marcações e packs podem ficar em dívida.', 'só marcações e packs ficam em dívida');
select throws_ok($$ select public.sale_checkout('c2000000-0000-0000-0000-000000000001', '[]', 'cash', null, false, null) $$,
  '23514', 'Junta pelo menos uma linha (máximo 20).', 'venda vazia não');
select throws_ok($$ select public.sale_checkout('c2000000-0000-0000-0000-000000000001',
  '[{"kind":"other","note":"Creme","amount_cents":1500}]', 'bitcoin', null, false, null) $$,
  '23514', 'Escolhe a forma de pagamento.', 'forma de pagamento desconhecida não');

-- 4. Venda completa: marcação + serviço + pack, MB WAY, sem fatura -----------------------------
insert into pg_temp.r values ('s1', public.sale_checkout('c2000000-0000-0000-0000-000000000001',
  '[{"kind":"appointment","appointment_id":"ab200000-0000-0000-0000-000000000001","amount_cents":3000},
    {"kind":"service","service_id":"5e200000-0000-0000-0000-000000000002","amount_cents":2000},
    {"kind":"pack","pack_type_id":"7a200000-0000-0000-0000-000000000001","amount_cents":14000}]',
  'mbway', null, false, null));
reset role;
select is((select count(*)::int from public.manual_payments
            where client_id = 'c2000000-0000-0000-0000-000000000001' and method = 'mbway' and voided_at is null),
  3, 'três pagamentos em MB WAY');
select is((select note from public.manual_payments
            where id = (select (v -> 'payments' ->> 1)::uuid from pg_temp.r where k = 's1')),
  'Pressoterapia Venda', 'o serviço sem marcação fica com o nome do serviço (vai para a fatura)');
select is((select price_cents from public.client_packs
            where id = (select (v -> 'packs' ->> 0)::uuid from pg_temp.r where k = 's1')),
  14000, 'o pack foi vendido');
select is((select v -> 'job' from pg_temp.r where k = 's1'), 'null'::jsonb, 'sem pedido de fatura');

-- 5. Dívida: o pack é vendido sem pagamento ------------------------------------------------------
select pg_temp.act_as('a2000000-0000-0000-0000-000000000001');
set local role authenticated;
insert into pg_temp.r values ('s2', public.sale_checkout('c2000000-0000-0000-0000-000000000001',
  '[{"kind":"pack","pack_type_id":"7a200000-0000-0000-0000-000000000001","amount_cents":14000}]',
  'debt', null, false, null));
reset role;
select is((select cardinality(array(select jsonb_array_elements(v -> 'payments'))) from pg_temp.r where k = 's2'),
  0, 'em dívida: nenhum pagamento');
select is((select count(*)::int from public.client_packs where client_id = 'c2000000-0000-0000-0000-000000000001'),
  2, 'em dívida: o pack fica vendido (por pagar)');

-- 6. Com o Moloni ligado: um só pedido de fatura para a venda toda ----------------------------
update public.invoicing_settings set moloni_enabled = true;
select pg_temp.act_as('a2000000-0000-0000-0000-000000000001');
set local role authenticated;
insert into pg_temp.r values ('s3', public.sale_checkout('c2000000-0000-0000-0000-000000000001',
  '[{"kind":"appointment","appointment_id":"ab200000-0000-0000-0000-000000000002","amount_cents":3000},
    {"kind":"other","note":"Bola de pilates","amount_cents":1200}]',
  'card', null, true, 'print'));
reset role;
select is((select status || '|' || total_cents || '|' || nif || '|' || delivery from public.invoice_jobs
            where id = (select (v ->> 'job')::uuid from pg_temp.r where k = 's3')),
  'queued|4200|123456789|print', 'uma fatura-recibo com as duas linhas, o NIF da ficha, para imprimir');
select is((select count(*)::int from public.invoice_job_payments
            where job_id = (select (v ->> 'job')::uuid from pg_temp.r where k = 's3') and active),
  2, 'os dois pagamentos vão na mesma fatura');

-- 7. Emissão automática ligada: a escolha da janela manda ---------------------------------------
update public.invoicing_settings set auto_issue = true;
select pg_temp.act_as('a2000000-0000-0000-0000-000000000001');
set local role authenticated;
insert into pg_temp.r values ('s4', public.sale_checkout('c2000000-0000-0000-0000-000000000001',
  '[{"kind":"other","note":"Só registar","amount_cents":500}]', 'cash', null, false, null));
insert into pg_temp.r values ('s5', public.sale_checkout('c2000000-0000-0000-0000-000000000002',
  '[{"kind":"other","note":"Emitir sem NIF","amount_cents":700}]', 'cash', null, true, 'print'));
select throws_ok($$ select public.sale_checkout('c2000000-0000-0000-0000-000000000002',
  '[{"kind":"other","note":"Por email","amount_cents":700}]', 'cash', null, true, 'email') $$,
  '23514', 'O cliente não tem email na ficha: escolhe imprimir.', 'por email só com email na ficha');
select throws_ok($$ select public.sale_checkout('c2000000-0000-0000-0000-000000000002',
  '[{"kind":"other","note":"Sem escolha","amount_cents":700}]', 'cash', null, true, null) $$,
  '23514', 'Escolhe se a fatura é impressa ou enviada por email.', 'emitir obriga a escolher imprimir ou email');
reset role;
select is((select count(*)::int from public.invoice_job_payments
            where payment_id = (select (v -> 'payments' ->> 0)::uuid from pg_temp.r where k = 's4')),
  0, '"só registar o pagamento": não vai para a fila, mesmo com a emissão automática ligada');
select is((select coalesce(nif, 'consumidor final') || '|' || total_cents || '|' || delivery from public.invoice_jobs
            where id = (select (v ->> 'job')::uuid from pg_temp.r where k = 's5')),
  'consumidor final|700|print', 'sem NIF na ficha: a fatura sai a consumidor final');
select is((select count(*)::int from public.invoice_job_payments
            where payment_id = (select (v -> 'payments' ->> 0)::uuid from pg_temp.r where k = 's5')),
  1, 'o pagamento vai num só pedido de fatura');
-- Um pagamento registado fora da venda, na mesma transação, continua a ir sozinho para a fila.
insert into public.manual_payments (client_id, kind, amount_cents, method, paid_on, note)
values ('c2000000-0000-0000-0000-000000000001', 'other', 300, 'cash', current_date, 'Fora da venda');
select is((select count(*)::int from public.invoice_job_payments jp
             join public.manual_payments p on p.id = jp.payment_id
            where p.note = 'Fora da venda' and jp.active),
  1, 'fora da venda, a emissão automática continua a funcionar');

select * from finish();
rollback;

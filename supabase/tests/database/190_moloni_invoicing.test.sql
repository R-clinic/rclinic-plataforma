-- Faturação no Moloni: definições, pedir a fatura, emissão automática, fila e resultado.
begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

insert into auth.users (id, email, email_confirmed_at) values
  ('a1900000-0000-0000-0000-000000000001', 'adm@fat.pt', now()),
  ('a1900000-0000-0000-0000-000000000002', 'rec@fat.pt', now()),
  ('a1900000-0000-0000-0000-000000000003', 'fis@fat.pt', now());
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('51900000-0000-0000-0000-000000000001', 'a1900000-0000-0000-0000-000000000001', 'Adm Fat', 'AdmF', 'adm@fat.pt', 'admin'),
  ('51900000-0000-0000-0000-000000000002', 'a1900000-0000-0000-0000-000000000002', 'Rec Fat', 'RecF', 'rec@fat.pt', 'reception'),
  ('51900000-0000-0000-0000-000000000003', 'a1900000-0000-0000-0000-000000000003', 'Fis Fat', 'FisF', 'fis@fat.pt', 'clinician');
insert into public.clients (id, full_name, nif, billing_name, city) values
  ('c1900000-0000-0000-0000-000000000001', 'Ana Fatura', '123456789', 'Ana F. Lda', 'Vagos'),
  ('c1900000-0000-0000-0000-000000000002', 'Bruno Final', null, null, null);

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

insert into public.manual_payments (id, client_id, kind, amount_cents, method, note) values
  ('f1900000-0000-0000-0000-000000000001', 'c1900000-0000-0000-0000-000000000001', 'other', 4000, 'cash', 'Consulta avulsa'),
  ('f1900000-0000-0000-0000-000000000002', 'c1900000-0000-0000-0000-000000000001', 'other', 2500, 'mbway', 'Avaliação'),
  ('f1900000-0000-0000-0000-000000000003', 'c1900000-0000-0000-0000-000000000002', 'other', 120000, 'card', 'Pack anual'),
  ('f1900000-0000-0000-0000-000000000004', 'c1900000-0000-0000-0000-000000000002', 'other', 3000, 'cash', 'Sessão');

-- 1. Permissões e interruptor ------------------------------------------------------------
select pg_temp.act_as('a1900000-0000-0000-0000-000000000003');
set local role authenticated;
select throws_ok($$ select public.invoice_request(array['f1900000-0000-0000-0000-000000000001'::uuid], null) $$,
  '42501', null, 'fisioterapeuta não pede faturas');
reset role;

select pg_temp.act_as('a1900000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ select public.invoice_request(array['f1900000-0000-0000-0000-000000000001'::uuid], null) $$,
  '23514', 'A faturação no Moloni está desligada (Definições → Faturação).', 'desligada por omissão');
update public.invoicing_settings set moloni_enabled = true;
reset role;
select is((select moloni_enabled from public.invoicing_settings), false, 'receção não muda as definições da faturação');

select pg_temp.act_as('a1900000-0000-0000-0000-000000000001');
set local role authenticated;
update public.invoicing_settings set moloni_enabled = true, company_id = 5, document_set_id = 7,
       payment_method_ids = '{"cash": 1, "mbway": 2, "card": 3}';
reset role;
select is((select moloni_enabled from public.invoicing_settings), true, 'administrador liga a faturação');
select is((select exemption_reason from public.invoicing_settings), 'M07', 'isenção por omissão: M07 (Art. 9.º CIVA)');

-- 2. Pedir a fatura ----------------------------------------------------------------------
select pg_temp.act_as('a1900000-0000-0000-0000-000000000002');
set local role authenticated;
create temp table j1 as
select public.invoice_request(array['f1900000-0000-0000-0000-000000000001'::uuid,
                                    'f1900000-0000-0000-0000-000000000002'::uuid], '123 456 789') as id;
grant select on j1 to public;
select is((select status || '|' || total_cents || '|' || nif || '|' || source from public.invoice_jobs where id = (select id from j1)),
  'queued|6500|123456789|manual', 'uma fatura para dois pagamentos, com NIF');
select throws_ok($$ select public.invoice_request(array['f1900000-0000-0000-0000-000000000001'::uuid], null) $$,
  '23514', 'Um dos pagamentos já está a ser faturado no Moloni.', 'o mesmo pagamento não vai duas vezes');
select throws_ok($$ select public.invoice_request(array['f1900000-0000-0000-0000-000000000003'::uuid,
                                                         'f1900000-0000-0000-0000-000000000004'::uuid,
                                                         'f1900000-0000-0000-0000-000000000001'::uuid], null) $$,
  '23514', null, 'pagamentos de clientes diferentes não');
select throws_ok($$ select public.invoice_request(array['f1900000-0000-0000-0000-000000000003'::uuid], '') $$,
  '23514', 'A partir deste valor a fatura tem de levar o NIF do cliente.', 'consumidor final a partir de 1000 €: não');
select throws_ok($$ select public.invoice_request(array['f1900000-0000-0000-0000-000000000004'::uuid], '12345') $$,
  '23514', 'O NIF tem 9 algarismos.', 'NIF inválido');
create temp table j2 as
select public.invoice_request(array['f1900000-0000-0000-0000-000000000004'::uuid], null) as id;
grant select on j2 to public;
select is((select nif from public.invoice_jobs where id = (select id from j2)), null, 'consumidor final abaixo do limite');
reset role;

-- 3. Servidor: reservar e marcar ------------------------------------------------------------
set local role service_role;
create temp table c1 as select public.invoice_jobs_claim(10, (select id from j1)) as r;
grant select on c1 to public;
reset role;
select is(jsonb_array_length((select r from c1) -> 'jobs'), 1, 'reserva só a emissão pedida');
select is((select r from c1) #>> '{jobs,0,client,name}', 'Ana F. Lda', 'nome de faturação da ficha');
select is((select string_agg(x ->> 'description' || '|' || (x ->> 'amount_cents') || '|' || (x ->> 'method'), ', ')
             from jsonb_array_elements((select r from c1) #> '{jobs,0,lines}') x),
  'Consulta avulsa|4000|cash, Avaliação|2500|mbway', 'linhas com descrição, valor e forma');
select is((select r from c1) #>> '{settings,exemption_reason}', 'M07', 'leva as definições');
select is((select status from public.invoice_jobs where id = (select id from j1)), 'processing', 'fica em emissão');

set local role service_role;
select public.invoice_jobs_mark((select id from j1), 'issued', 'FR 2026/15', current_date, 991, null, true);
reset role;
select is((select string_agg(number || '|' || source || '|' || nif, ',') from public.payment_invoices
            where payment_id in ('f1900000-0000-0000-0000-000000000001', 'f1900000-0000-0000-0000-000000000002')),
  'FR 2026/15|moloni|123456789,FR 2026/15|moloni|123456789', 'emitida: a fatura fica nos dois pagamentos');
select is(private.invoice_state('f1900000-0000-0000-0000-000000000001'), 'nif', 'deixa de estar por faturar');

-- Falhas: volta a tentar, mais tarde; à 5.ª fica com erro e o pagamento fica livre.
update public.invoice_jobs set attempts = 4 where id = (select id from j2);
set local role service_role;
select public.invoice_jobs_claim(10, (select id from j2));
select public.invoice_jobs_mark((select id from j2), 'failed', null, null, null, 'Moloni indisponível', true);
reset role;
select is((select status || '|' || error from public.invoice_jobs where id = (select id from j2)),
  'failed|Moloni indisponível', 'à 5.ª tentativa fica com erro');
select is((select active from public.invoice_job_payments where job_id = (select id from j2)), false,
  'pagamento livre para emitir de novo ou registar à mão');

-- Tentar outra vez.
select pg_temp.act_as('a1900000-0000-0000-0000-000000000002');
set local role authenticated;
select public.invoice_job_retry((select id from j2));
reset role;
select is((select status || '|' || attempts from public.invoice_jobs where id = (select id from j2)), 'queued|0',
  'tentar outra vez: volta à fila');
set local role service_role;
select public.invoice_jobs_claim(10, (select id from j2));
select public.invoice_jobs_mark((select id from j2), 'failed', null, null, null, 'tempo esgotado', true);
reset role;
select ok((select status = 'queued' and next_attempt_at > now() from public.invoice_jobs where id = (select id from j2)),
  'falha passageira: volta à fila mais tarde');

-- Modo de teste: nada emitido, continua por faturar.
update public.invoice_jobs set next_attempt_at = now() where id = (select id from j2);
set local role service_role;
select public.invoice_jobs_claim(10, (select id from j2));
select public.invoice_jobs_mark((select id from j2), 'test', null, null, null, 'Modo de teste', true);
reset role;
select is(private.invoice_state('f1900000-0000-0000-0000-000000000004'), 'pending', 'teste: continua por faturar');
select is((select private.payment_json(p) #>> '{job,status}' from public.manual_payments p
            where id = 'f1900000-0000-0000-0000-000000000004'), 'test', 'a Caixa vê que foi teste');

-- 4. Emissão automática ------------------------------------------------------------------
update public.invoicing_settings set auto_issue = true;
insert into public.manual_payments (id, client_id, kind, amount_cents, method, note) values
  ('f1900000-0000-0000-0000-000000000005', 'c1900000-0000-0000-0000-000000000001', 'other', 1500, 'cash', 'A'),
  ('f1900000-0000-0000-0000-000000000006', 'c1900000-0000-0000-0000-000000000001', 'other', 1500, 'cash', 'B');
select is((select count(distinct jp.job_id)::int || '|' || max(j.total_cents) || '|' || max(j.nif)
             from public.invoice_job_payments jp join public.invoice_jobs j on j.id = jp.job_id
            where jp.payment_id in ('f1900000-0000-0000-0000-000000000005', 'f1900000-0000-0000-0000-000000000006')),
  '1|3000|123456789', 'registados de uma vez: uma só fatura, com o NIF da ficha');
insert into public.manual_payments (id, client_id, kind, amount_cents, method, note) values
  ('f1900000-0000-0000-0000-000000000007', 'c1900000-0000-0000-0000-000000000002', 'other', 150000, 'card', 'Grande');
select is((select count(*)::int from public.invoice_job_payments where payment_id = 'f1900000-0000-0000-0000-000000000007'),
  0, 'sem NIF e acima do limite: fica por faturar');

-- Anular o pagamento cancela a emissão por fazer.
select pg_temp.act_as('a1900000-0000-0000-0000-000000000002');
set local role authenticated;
select public.payment_void('f1900000-0000-0000-0000-000000000005', 'engano');
reset role;
select is((select j.status from public.invoice_jobs j join public.invoice_job_payments jp on jp.job_id = j.id
            where jp.payment_id = 'f1900000-0000-0000-0000-000000000005'), 'cancelled', 'pagamento anulado → emissão cancelada');

-- Cancelar à mão (com motivo).
select pg_temp.act_as('a1900000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ select public.invoice_job_cancel((select id from j2), '') $$, '23514', 'Escreve o motivo.',
  'cancelar exige motivo');
select lives_ok($$ select public.invoice_job_cancel((select id from j2), 'faturado à mão') $$, 'cancelar emissão de teste');
reset role;

select * from finish();
rollback;

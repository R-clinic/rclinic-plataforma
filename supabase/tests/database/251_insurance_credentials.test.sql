-- Credenciais dos seguros e fatura-recibo com os códigos dos atos: o preço da sessão
-- divide-se pelos códigos (o 1.º leva os cêntimos que sobram); só pagamentos do cliente
-- da credencial; a credencial tem de ser de um seguro do mesmo cliente; junta com a ficha.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email) values
  ('a2510000-0000-0000-0000-000000000001', 'adm@cred.pt'),
  ('a2510000-0000-0000-0000-000000000002', 'rec@cred.pt'),
  ('a2510000-0000-0000-0000-000000000003', 'fis@cred.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('52510000-0000-0000-0000-000000000001', 'a2510000-0000-0000-0000-000000000001', 'Adm Cred', 'AdmC', 'adm@cred.pt', 'admin'),
  ('52510000-0000-0000-0000-000000000002', 'a2510000-0000-0000-0000-000000000002', 'Rec Cred', 'RecC', 'rec@cred.pt', 'reception'),
  ('52510000-0000-0000-0000-000000000003', 'a2510000-0000-0000-0000-000000000003', 'Fis Cred', 'FisC', 'fis@cred.pt', 'clinician_readonly');
insert into public.clients (id, full_name, nif) values
  ('c2510000-0000-0000-0000-00000000000a', 'Ana Credencial', '123456789'),
  ('c2510000-0000-0000-0000-00000000000b', 'Bruno Outro', null),
  ('c2510000-0000-0000-0000-00000000000c', 'Ana Credencial (repetida)', null);
insert into public.insurers (id, name) values ('15510000-0000-0000-0000-000000000001', 'Seguro Cred');
insert into public.client_insurances (id, client_id, insurer_id) values
  ('1c510000-0000-0000-0000-00000000000a', 'c2510000-0000-0000-0000-00000000000a', '15510000-0000-0000-0000-000000000001'),
  ('1c510000-0000-0000-0000-00000000000b', 'c2510000-0000-0000-0000-00000000000b', '15510000-0000-0000-0000-000000000001'),
  ('1c510000-0000-0000-0000-00000000000c', 'c2510000-0000-0000-0000-00000000000c', '15510000-0000-0000-0000-000000000001');
insert into public.manual_payments (id, client_id, kind, amount_cents, method) values
  ('f2510000-0000-0000-0000-000000000001', 'c2510000-0000-0000-0000-00000000000a', 'other', 45000, 'card'),
  ('f2510000-0000-0000-0000-000000000002', 'c2510000-0000-0000-0000-00000000000a', 'other', 4000, 'cash'),
  ('f2510000-0000-0000-0000-000000000003', 'c2510000-0000-0000-0000-00000000000b', 'other', 3000, 'cash');

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

-- 1. Códigos dos atos: só com catalog.manage; já vêm os habituais.
select pg_temp.act_as('a2510000-0000-0000-0000-000000000002');
set local role authenticated;
select ok((select count(*) from public.insurance_act_codes where code in ('2273', '2343')) = 2,
  'a equipa lê os códigos (já vêm os habituais)');
select throws_ok($$ insert into public.insurance_act_codes (code, label) values ('9999', 'X') $$,
  '42501', null, 'a receção não cria códigos');
reset role;
select throws_ok($$ insert into public.insurance_act_codes (code, label) values ('12 34', 'X') $$,
  '23514', null, 'código só com letras, algarismos, ponto e hífen');

-- 2. Credenciais: a receção acrescenta; regras na BD.
select pg_temp.act_as('a2510000-0000-0000-0000-000000000002');
set local role authenticated;
insert into public.client_credentials (id, client_id, client_insurance_id, number, sessions, codes) values
  ('cc510000-0000-0000-0000-000000000001', 'c2510000-0000-0000-0000-00000000000a',
   '1c510000-0000-0000-0000-00000000000a', 'CR-1', 15, '{2273,2292,2343,2345,2348}');
select is((select created_by from public.client_credentials where id = 'cc510000-0000-0000-0000-000000000001'),
  '52510000-0000-0000-0000-000000000002'::uuid, 'fica quem acrescentou a credencial');
select throws_ok($$ insert into public.client_credentials (client_id, client_insurance_id, codes)
                    values ('c2510000-0000-0000-0000-00000000000a', '1c510000-0000-0000-0000-00000000000b', '{2273}') $$,
  '23514', null, 'o seguro tem de ser do mesmo cliente');
select throws_ok($$ insert into public.client_credentials (client_id, client_insurance_id, codes)
                    values ('c2510000-0000-0000-0000-00000000000a', '1c510000-0000-0000-0000-00000000000a', '{2273,2273}') $$,
  '23514', null, 'códigos repetidos não');
select throws_ok($$ insert into public.client_credentials (client_id, client_insurance_id, codes)
                    values ('c2510000-0000-0000-0000-00000000000a', '1c510000-0000-0000-0000-00000000000a', '{0000}') $$,
  '23514', null, 'só códigos que existem');
delete from public.client_credentials where id = 'cc510000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.client_credentials where id = 'cc510000-0000-0000-0000-000000000001'), 1,
  'credenciais não se apagam');
insert into public.client_credentials (id, client_id, client_insurance_id, codes) values
  ('cc510000-0000-0000-0000-000000000002', 'c2510000-0000-0000-0000-00000000000b',
   '1c510000-0000-0000-0000-00000000000b', '{2273}'),
  ('cc510000-0000-0000-0000-000000000003', 'c2510000-0000-0000-0000-00000000000a',
   '1c510000-0000-0000-0000-00000000000a', '{2273,2343,2345}');
reset role;

-- Só consulta: vê, não acrescenta.
select pg_temp.act_as('a2510000-0000-0000-0000-000000000003');
set local role authenticated;
select throws_ok($$ insert into public.client_credentials (client_id, client_insurance_id, codes)
                    values ('c2510000-0000-0000-0000-00000000000a', '1c510000-0000-0000-0000-00000000000a', '{2273}') $$,
  '42501', null, 'sem clients.manage não acrescenta credenciais');
reset role;

-- 3. Fatura com os códigos.
update public.invoicing_settings set moloni_enabled = true;
select pg_temp.act_as('a2510000-0000-0000-0000-000000000002');
set local role authenticated;
create temp table j as
select public.invoice_request_codes(array['f2510000-0000-0000-0000-000000000001'::uuid], '123456789',
  'cc510000-0000-0000-0000-000000000001', 15) as id;
grant select on j to public;
select is((select code_lines from public.invoice_jobs where id = (select id from j)),
  '[{"code":"2273","label":"Ultra-sons","qty":15,"unit_cents":600},
    {"code":"2292","label":"Terapia por calor Húmido","qty":15,"unit_cents":600},
    {"code":"2343","label":"Massagem Manual de mais de uma região","qty":15,"unit_cents":600},
    {"code":"2345","label":"Mobilização Articular Passiva","qty":15,"unit_cents":600},
    {"code":"2348","label":"Técnicas Especiais de Cinesiterapia","qty":15,"unit_cents":600}]'::jsonb,
  '450 € em 15 sessões com 5 códigos = 6 € por código (como a fatura do exemplo)');
select is((select nif || '|' || credential_id from public.invoice_jobs where id = (select id from j)),
  '123456789|cc510000-0000-0000-0000-000000000001', 'leva o NIF e a credencial');
select throws_ok($$ select public.invoice_request_codes(array['f2510000-0000-0000-0000-000000000002'::uuid], null,
                      'cc510000-0000-0000-0000-000000000003', 3) $$,
  '23514', null, '40 € não se divide certo por 3 sessões');
create temp table j2 as
select public.invoice_request_codes(array['f2510000-0000-0000-0000-000000000002'::uuid], null,
  'cc510000-0000-0000-0000-000000000003', 1) as id;
grant select on j2 to public;
select is((select string_agg(l ->> 'unit_cents', '+' order by i) from jsonb_array_elements(
             (select code_lines from public.invoice_jobs where id = (select id from j2))) with ordinality x(l, i)),
  '1334+1333+1333',
  '40 € numa sessão com 3 códigos: o 1.º leva o cêntimo que sobra (13,34 + 13,33 + 13,33)');
select throws_ok($$ select public.invoice_request_codes(array['f2510000-0000-0000-0000-000000000003'::uuid], null,
                      'cc510000-0000-0000-0000-000000000003', 1) $$,
  '23514', null, 'credencial de outro cliente não');
reset role;
select pg_temp.act_as('a2510000-0000-0000-0000-000000000003');
set local role authenticated;
select throws_ok($$ select public.invoice_request_codes(array['f2510000-0000-0000-0000-000000000003'::uuid], null,
                      'cc510000-0000-0000-0000-000000000002', 1) $$,
  '42501', null, 'sem payments.manage não pede faturas');
reset role;

-- 4. Juntar fichas: a credencial passa com o seguro.
insert into public.client_credentials (id, client_id, client_insurance_id, codes) values
  ('cc510000-0000-0000-0000-00000000000c', 'c2510000-0000-0000-0000-00000000000c',
   '1c510000-0000-0000-0000-00000000000c', '{2273}');
select pg_temp.act_as('a2510000-0000-0000-0000-000000000001');
set local role authenticated;
select public.client_merge('c2510000-0000-0000-0000-00000000000a', 'c2510000-0000-0000-0000-00000000000c');
select is((select client_id from public.client_credentials where id = 'cc510000-0000-0000-0000-00000000000c'),
  'c2510000-0000-0000-0000-00000000000a'::uuid, 'a credencial passou para a ficha que fica');

reset role;
select * from finish();
rollback;

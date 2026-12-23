-- Registo de auditoria à vista: só quem tem audit.view; filtros por cliente, pessoa e tipo;
-- o cliente descobre-se pela tabela; consultar o registo também fica registado.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id, email) values
  ('a3260000-0000-0000-0000-000000000001', 'admin@audit.pt'),
  ('a3260000-0000-0000-0000-000000000002', 'rec@audit.pt'),
  ('a3260000-0000-0000-0000-000000000003', 'cli@audit.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('53260000-0000-0000-0000-000000000001', 'a3260000-0000-0000-0000-000000000001', 'Admin Audit', 'AdmAu', 'admin@audit.pt', 'admin'),
  ('53260000-0000-0000-0000-000000000002', 'a3260000-0000-0000-0000-000000000002', 'Rita Receção', 'Rita', 'rec@audit.pt', 'reception_basic');
insert into public.clients (id, full_name, email, user_id) values
  ('c3260000-0000-0000-0000-00000000000a', 'Ana Audit', 'a@audit.pt', 'a3260000-0000-0000-0000-000000000003'),
  ('c3260000-0000-0000-0000-00000000000b', 'Bruno Audit', 'b@audit.pt', null);

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

-- A receção abre a ficha da Ana, muda-a e regista um consentimento; abre a do Bruno.
select pg_temp.act_as('a3260000-0000-0000-0000-000000000002');
set local role authenticated;
select public.log_client_view('c3260000-0000-0000-0000-00000000000a');
select public.log_client_view('c3260000-0000-0000-0000-00000000000b');
reset role;
update public.clients set profession = 'Professora' where id = 'c3260000-0000-0000-0000-00000000000a';
insert into public.client_consents (client_id, purpose, granted, source)
values ('c3260000-0000-0000-0000-00000000000a', 'surveys', true, 'reception');
-- Uma consulta à ficha clínica (id do cliente) e uma ação da própria cliente no portal.
insert into audit.log (actor_id, actor_role, action, table_schema, table_name, record_id)
values ('a3260000-0000-0000-0000-000000000002', 'authenticated', 'VIEW', 'clinical', 'record',
        'c3260000-0000-0000-0000-00000000000a'),
       ('a3260000-0000-0000-0000-000000000003', 'authenticated', 'VIEW', 'public', 'clients',
        'c3260000-0000-0000-0000-00000000000a');

-- 1. Sem permissão ------------------------------------------------------------------------------
set local role authenticated;
select throws_ok($$ select * from public.audit_log_list(current_date, current_date) $$,
  '42501', null, 'a receção não vê o registo');
reset role;

-- 2. Administrador --------------------------------------------------------------------------------
select pg_temp.act_as('a3260000-0000-0000-0000-000000000001');
set local role authenticated;

select throws_ok($$ select * from public.audit_log_list(current_date - 400, current_date) $$,
  '23514', null, 'período de mais de um ano é recusado');

create temp table ana on commit drop as
  select * from public.audit_log_list(current_date, current_date, null, 'c3260000-0000-0000-0000-00000000000a');
select is((select count(*)::int from ana), 6, 'Ana: criada, 2 consultas à ficha, clínica, mudança e consentimento');
select ok(not exists (select 1 from ana where record_id = 'c3260000-0000-0000-0000-00000000000b'),
  'o que é do Bruno não aparece no filtro da Ana');
select is((select count(*)::int from ana where client_id = 'c3260000-0000-0000-0000-00000000000a'), 6,
  'cada linha diz que é da Ana');
select is((select client_name from ana where table_name = 'client_consents'), 'Ana Audit',
  'o consentimento descobre a cliente pela tabela');
select is((select changed_columns from ana where action = 'UPDATE' and table_name = 'clients'),
  array['profession']::text[], 'mudança: só os nomes das colunas');
select is((select actor_name || '/' || actor_kind from ana where table_name = 'record'),
  'Rita Receção/staff', 'quem abriu a ficha clínica');
select is((select actor_kind || '/' || actor_name from ana
            where action = 'VIEW' and actor_name = 'Ana Audit'), 'client/Ana Audit',
  'ação da própria cliente no portal');

select is((select count(*)::int from public.audit_log_list(current_date, current_date, null,
             'c3260000-0000-0000-0000-00000000000a', 'view')), 3, 'só as consultas');
select is((select count(*)::int from public.audit_log_list(current_date, current_date,
             '53260000-0000-0000-0000-000000000002', null, 'view')
            where table_schema <> 'audit'), 3, 'só o que a Rita viu (Ana, Bruno e ficha clínica)');
select is((select max(total)::int from public.audit_log_list(current_date, current_date, null,
             'c3260000-0000-0000-0000-00000000000a', null, 2)), 6, 'página de 2 com o total certo');
reset role;

select ok((select count(*) from audit.log where table_schema = 'audit' and table_name = 'log'
            and actor_id = 'a3260000-0000-0000-0000-000000000001') >= 4,
  'consultar o registo também fica registado');

select * from finish();
rollback;

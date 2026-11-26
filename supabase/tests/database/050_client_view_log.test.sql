-- Consultas a fichas de clientes ficam registadas (sem valores).
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email) values
  ('a5000000-0000-0000-0000-000000000001', 'rec@view.pt'),
  ('a5000000-0000-0000-0000-000000000002', 'out@view.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('55000000-0000-0000-0000-000000000001', 'a5000000-0000-0000-0000-000000000001', 'Rec V', 'Rec', 'rec@view.pt', 'reception');
insert into public.clients (id, full_name) values
  ('c5000000-0000-0000-0000-000000000001', 'Cliente Visto');

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

set local role anon;
select throws_ok(
  $$ select public.log_client_view('c5000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'anónimo não pode registar consultas');
reset role;

-- Quem não é da equipa não pode
select pg_temp.act_as('a5000000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok(
  $$ select public.log_client_view('c5000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'fora da equipa: sem permissão');
reset role;

-- Receção pode, e fica registado
select pg_temp.act_as('a5000000-0000-0000-0000-000000000001');
set local role authenticated;
select lives_ok(
  $$ select public.log_client_view('c5000000-0000-0000-0000-000000000001') $$,
  'receção regista a consulta');
select throws_ok(
  $$ select public.log_client_view('c5000000-0000-0000-0000-00000000dead') $$,
  'P0002', null, 'cliente inexistente: erro');
reset role;

select is(
  (select count(*)::int from audit.log
    where action = 'VIEW' and table_name = 'clients'
      and record_id = 'c5000000-0000-0000-0000-000000000001'
      and actor_id = 'a5000000-0000-0000-0000-000000000001'),
  1, 'consulta registada com quem e que ficha');
select is(
  (select changed_columns from audit.log
    where action = 'VIEW' and record_id = 'c5000000-0000-0000-0000-000000000001'),
  null, 'o registo não guarda colunas nem valores da ficha');

select * from finish();
rollback;

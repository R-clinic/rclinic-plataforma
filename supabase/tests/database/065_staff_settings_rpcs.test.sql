-- Gravar horário, serviços/salas e exceções de uma vez.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id, email) values
  ('a6500000-0000-0000-0000-000000000001', 'adm@rpc.pt'),
  ('a6500000-0000-0000-0000-000000000002', 'rec@rpc.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('56500000-0000-0000-0000-000000000001', 'a6500000-0000-0000-0000-000000000001', 'Adm R', 'Adm', 'adm@rpc.pt', 'admin'),
  ('56500000-0000-0000-0000-000000000002', 'a6500000-0000-0000-0000-000000000002', 'Rec R', 'Rec', 'rec@rpc.pt', 'reception'),
  ('56500000-0000-0000-0000-000000000003', null, 'Pro R', 'Pro', 'pro@rpc.pt', 'clinician');
insert into public.services (id, discipline_id, name, duration_min) values
  ('5e500000-0000-0000-0000-000000000001', 'physio', 'Serv RPC', 45);

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

-- Receção não gere a equipa
select pg_temp.act_as('a6500000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok(
  $$ select public.set_working_hours('56500000-0000-0000-0000-000000000003', '[]') $$,
  '42501', null, 'receção não muda horários');
reset role;

select pg_temp.act_as('a6500000-0000-0000-0000-000000000001');
set local role authenticated;
select lives_ok($$ select public.set_working_hours('56500000-0000-0000-0000-000000000003',
  '[{"weekday":1,"start":"09:00","end":"13:00"},{"weekday":1,"start":"14:00","end":"19:00"},{"weekday":6,"start":"09:00","end":"13:00"}]') $$,
  'administrador grava o horário');
select is((select count(*)::int from public.working_hours where staff_id = '56500000-0000-0000-0000-000000000003'),
  3, 'três intervalos gravados');
select throws_ok($$ select public.set_working_hours('56500000-0000-0000-0000-000000000003',
  '[{"weekday":2,"start":"09:00","end":"13:00"},{"weekday":2,"start":"12:00","end":"15:00"}]') $$,
  '23514', null, 'intervalos sobrepostos recusados');
select is((select count(*)::int from public.working_hours where staff_id = '56500000-0000-0000-0000-000000000003'),
  3, 'horário antigo mantém-se quando a gravação falha');

select lives_ok($$ select public.set_staff_services_rooms('56500000-0000-0000-0000-000000000003',
  array['5e500000-0000-0000-0000-000000000001'::uuid],
  array(select id from public.resources where name in ('Gabinete 2', 'Gabinete 1') order by name desc)) $$,
  'serviços e salas gravados');
select is((select array_agg(r.name order by p.rank) from public.staff_resource_preferences p
           join public.resources r on r.id = p.resource_id
          where p.staff_id = '56500000-0000-0000-0000-000000000003'),
  array['Gabinete 2', 'Gabinete 1'], 'salas pela ordem escolhida');

select lives_ok($$ select public.set_staff_overrides('56500000-0000-0000-0000-000000000003',
  '{"agenda.view_all": true, "clinical.access": false}') $$, 'exceções gravadas');
select is((select count(*)::int from public.staff_permission_overrides where staff_id = '56500000-0000-0000-0000-000000000003'),
  2, 'duas exceções');
select lives_ok($$ select public.set_staff_overrides('56500000-0000-0000-0000-000000000003', '{}') $$,
  'limpar exceções');

select lives_ok($$ select public.set_service_links('5e500000-0000-0000-0000-000000000001',
  array(select id from public.resources where name = 'Ginásio'),
  array['56500000-0000-0000-0000-000000000001'::uuid]) $$, 'salas e profissionais do serviço');
select is((select array_agg(staff_id) from public.staff_services where service_id = '5e500000-0000-0000-0000-000000000001'),
  array['56500000-0000-0000-0000-000000000001'::uuid], 'quem faz o serviço foi substituído');
reset role;

select pg_temp.act_as('a6500000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ select public.set_service_links('5e500000-0000-0000-0000-000000000001', '{}', null) $$,
  '42501', null, 'receção não muda serviços');
reset role;

select * from finish();
rollback;

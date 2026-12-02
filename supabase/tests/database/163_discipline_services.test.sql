-- Especialidade ↔ serviços: dar/tirar a especialidade liga/desliga os serviços dela;
-- serviço novo fica com os profissionais da especialidade.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email) values
  ('a1630000-0000-0000-0000-000000000001', 'adm@ds.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('51630000-0000-0000-0000-000000000001', 'a1630000-0000-0000-0000-000000000001', 'Adm DS', 'Adm', 'adm@ds.pt', 'admin'),
  ('51630000-0000-0000-0000-000000000003', null, 'Nova DS', 'Nova', 'nova@ds.pt', 'clinician'),
  ('51630000-0000-0000-0000-000000000004', null, 'Velha DS', 'Velha', 'velha@ds.pt', 'clinician');
update public.staff_members set is_active = false where id = '51630000-0000-0000-0000-000000000004';
insert into public.staff_disciplines (staff_id, discipline_id) values
  ('51630000-0000-0000-0000-000000000004', 'speech');
create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;
create function pg_temp.svc_count(p_staff uuid, p_disc text)
returns int language sql as $$
  select count(*)::int from public.staff_services ss
    join public.services s on s.id = ss.service_id
   where ss.staff_id = p_staff and s.discipline_id = p_disc;
$$;
grant execute on function pg_temp.svc_count(uuid, text) to authenticated;

select pg_temp.act_as('a1630000-0000-0000-0000-000000000001');
set local role authenticated;

select is(pg_temp.svc_count('51630000-0000-0000-0000-000000000003', 'speech'), 0,
  'sem especialidade, sem serviços');
insert into public.staff_disciplines (staff_id, discipline_id) values
  ('51630000-0000-0000-0000-000000000003', 'speech');
select is(pg_temp.svc_count('51630000-0000-0000-0000-000000000003', 'speech'),
  (select count(*)::int from public.services where discipline_id = 'speech' and is_active),
  'dar a especialidade liga todos os serviços ativos dela');

insert into public.services (id, discipline_id, name, duration_min) values
  ('5e163000-0000-0000-0000-000000000001', 'speech', 'Fala DS nova', 45);
reset role;
insert into public.staff_services (staff_id, service_id) values
  ('51630000-0000-0000-0000-000000000003', '5e163000-0000-0000-0000-000000000001');
set local role authenticated;

-- Afinar à mão continua a funcionar: tirar um serviço não é desfeito.
select lives_ok($$ select public.set_staff_services_rooms('51630000-0000-0000-0000-000000000003',
  array(select id from public.services where discipline_id = 'speech'
         and id <> '5e163000-0000-0000-0000-000000000001'), '{}') $$, 'afinar os serviços');
select ok(not exists (select 1 from public.staff_services
                       where staff_id = '51630000-0000-0000-0000-000000000003'
                         and service_id = '5e163000-0000-0000-0000-000000000001'),
  'o serviço tirado fica tirado');

delete from public.staff_disciplines
 where staff_id = '51630000-0000-0000-0000-000000000003' and discipline_id = 'speech';
select is(pg_temp.svc_count('51630000-0000-0000-0000-000000000003', 'speech'), 0,
  'tirar a especialidade desliga os serviços dela');
reset role;

-- Lista com alguém que já não existe: grava o resto em vez de falhar.
select pg_temp.act_as('a1630000-0000-0000-0000-000000000001');
set local role authenticated;
select lives_ok($$ select public.set_service_links('5e163000-0000-0000-0000-000000000001', '{}',
  array['51630000-0000-0000-0000-000000000003'::uuid, '51630000-0000-0000-0000-0000000000ff'::uuid]) $$,
  'pessoa apagada na lista não impede gravar');
reset role;

select * from finish();
rollback;

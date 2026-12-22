-- Aula só num dia (sem turma), criada a partir da agenda do Pilates.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email, email_confirmed_at) values
  ('a2350000-0000-0000-0000-000000000001', 'rececao@aula1.pt', now()),
  ('a2350000-0000-0000-0000-000000000002', 'fisio@aula1.pt', now());
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('52350000-0000-0000-0000-000000000001', 'a2350000-0000-0000-0000-000000000001', 'Receção Aula', 'RecA', 'rececao@aula1.pt', 'reception'),
  ('52350000-0000-0000-0000-000000000002', 'a2350000-0000-0000-0000-000000000002', 'Fisio Aula', 'FisA', 'fisio@aula1.pt', 'clinician'),
  ('52350000-0000-0000-0000-000000000003', null, 'Instrutora Aula', 'InsA', 'inst@aula1.pt', 'pilates_instructor');
insert into public.services (id, discipline_id, name, duration_min, price_cents) values
  ('5e235000-0000-0000-0000-000000000001', 'pilates', 'Pilates aula extra', 50, 0),
  ('5e235000-0000-0000-0000-000000000002', 'physio', 'Fisio aula extra', 50, 0);
insert into public.staff_services (staff_id, service_id) values
  ('52350000-0000-0000-0000-000000000003', '5e235000-0000-0000-0000-000000000001'),
  ('52350000-0000-0000-0000-000000000003', '5e235000-0000-0000-0000-000000000002');
insert into public.resources (id, name, type, capacity) values
  ('4e235000-0000-0000-0000-000000000001', 'Estúdio Aula', 'studio', 6);

create temp table t as
select (((now() at time zone 'Europe/Lisbon')::date + 4) + time '11:00') at time zone 'Europe/Lisbon' as at;
grant select on t to authenticated;

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

-- Quem não gere o Pilates não cria.
select pg_temp.act_as('a2350000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ select public.pilates_session_create('5e235000-0000-0000-0000-000000000001',
  '52350000-0000-0000-0000-000000000003', '4e235000-0000-0000-0000-000000000001',
  (select at from t), 50::smallint, 4::smallint) $$, '42501', null, 'fisioterapeuta não cria aulas');
reset role;

select pg_temp.act_as('a2350000-0000-0000-0000-000000000001');
set local role authenticated;
select throws_ok($$ select public.pilates_session_create('5e235000-0000-0000-0000-000000000001',
  '52350000-0000-0000-0000-000000000003', '4e235000-0000-0000-0000-000000000001',
  now() - interval '1 hour', 50::smallint, 4::smallint) $$,
  '23514', 'Escolhe uma hora que ainda não passou.', 'hora já passada');
select throws_ok($$ select public.pilates_session_create('5e235000-0000-0000-0000-000000000002',
  '52350000-0000-0000-0000-000000000003', '4e235000-0000-0000-0000-000000000001',
  (select at from t), 50::smallint, 4::smallint) $$,
  '23514', 'Escolhe um serviço de Pilates.', 'só serviços de Pilates');
select throws_ok($$ select public.pilates_session_create('5e235000-0000-0000-0000-000000000001',
  '52350000-0000-0000-0000-000000000002', '4e235000-0000-0000-0000-000000000001',
  (select at from t), 50::smallint, 4::smallint) $$,
  '23514', 'Este profissional não faz este serviço.', 'instrutor tem de dar o serviço');
select throws_ok($$ select public.pilates_session_create('5e235000-0000-0000-0000-000000000001',
  '52350000-0000-0000-0000-000000000003', '4e235000-0000-0000-0000-000000000001',
  (select at from t), 50::smallint, 9::smallint) $$,
  '23514', 'A sala Estúdio Aula só leva 6 pessoas.', 'lotação acima da sala');
select throws_ok($$ select public.pilates_session_create('5e235000-0000-0000-0000-000000000001',
  '52350000-0000-0000-0000-000000000003', '4e235000-0000-0000-0000-000000000001',
  (select at from t), 5::smallint, 4::smallint) $$,
  '23514', 'Duração entre 15 e 240 minutos.', 'duração mínima');

create temp table made as
select public.pilates_session_create('5e235000-0000-0000-0000-000000000001',
  '52350000-0000-0000-0000-000000000003', '4e235000-0000-0000-0000-000000000001',
  (select at from t), 50::smallint, 4::smallint) as id;
reset role;

select is((select template_id from public.class_sessions where id = (select id from made)), null,
  'aula sem turma');
select is((select ends_at - starts_at from public.class_sessions where id = (select id from made)),
  interval '50 minutes', 'dura 50 minutos');
select is((select count(*)::int from public.occupancy
            where source_type = 'class_session' and source_id = (select id from made)), 2,
  'ocupa o instrutor e o estúdio');

-- À mesma hora, o estúdio já está ocupado.
select pg_temp.act_as('a2350000-0000-0000-0000-000000000001');
set local role authenticated;
select throws_ok($$ select public.pilates_session_create('5e235000-0000-0000-0000-000000000001',
  '52350000-0000-0000-0000-000000000003', '4e235000-0000-0000-0000-000000000001',
  (select at from t) + interval '20 minutes', 50::smallint, 4::smallint) $$,
  '23P01', null, 'estúdio e instrutor ocupados');
reset role;

-- Dia fechado: recusa.
insert into public.clinic_closures (day, reason)
select ((select at from t) at time zone 'Europe/Lisbon')::date + 1, 'Teste';
select pg_temp.act_as('a2350000-0000-0000-0000-000000000001');
set local role authenticated;
select throws_ok($$ select public.pilates_session_create('5e235000-0000-0000-0000-000000000001',
  '52350000-0000-0000-0000-000000000003', '4e235000-0000-0000-0000-000000000001',
  (select at from t) + interval '1 day', 50::smallint, 4::smallint) $$,
  '23514', 'A clínica está fechada nesse dia.', 'dia fechado');
reset role;

select * from finish();
rollback;

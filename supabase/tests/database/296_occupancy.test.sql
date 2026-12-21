-- Relatório de ocupação: meias horas do horário, sem dias fechados, ausências e bloqueios;
-- ocupadas por marcações não canceladas (faltas incluídas) e aulas; faltas por profissional.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email) values
  ('a2960000-0000-0000-0000-000000000001', 'admin@ocup.pt'),
  ('a2960000-0000-0000-0000-000000000002', 'rec@ocup.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('52960000-0000-0000-0000-000000000001', 'a2960000-0000-0000-0000-000000000001', 'Admin Ocup', 'AdmO', 'admin@ocup.pt', 'admin'),
  ('52960000-0000-0000-0000-000000000002', 'a2960000-0000-0000-0000-000000000002', 'Rec Ocup', 'RecO', 'rec@ocup.pt', 'reception'),
  ('52960000-0000-0000-0000-000000000003', null, 'Pro Ocup', 'ProO', 'pro@ocup.pt', 'clinician');
insert into public.services (id, discipline_id, name, duration_min, price_cents) values
  ('5e296000-0000-0000-0000-000000000001', 'physio', 'Fisio Ocup', 30, 3000),
  ('5e296000-0000-0000-0000-000000000002', 'pilates', 'Pilates Ocup', 30, 0);
insert into public.staff_services (staff_id, service_id) values
  ('52960000-0000-0000-0000-000000000003', '5e296000-0000-0000-0000-000000000001'),
  ('52960000-0000-0000-0000-000000000003', '5e296000-0000-0000-0000-000000000002');
insert into public.resources (id, name, type, capacity) values
  ('4e296000-0000-0000-0000-000000000001', 'Estúdio Ocup', 'studio', 3);

-- Semana de 2026-11-02 (segunda) a 2026-11-08.
-- Segunda 09–13 (8 meias horas), terça 09–11 (4), quinta 09–10 (2, mas a clínica fecha).
insert into public.working_hours (staff_id, weekday, start_time, end_time) values
  ('52960000-0000-0000-0000-000000000003', 1, '09:00', '13:00'),
  ('52960000-0000-0000-0000-000000000003', 2, '09:00', '11:00'),
  ('52960000-0000-0000-0000-000000000003', 4, '09:00', '10:00');
insert into public.clinic_closures (day, reason) values ('2026-11-05', 'Fecho de teste');
-- Segunda 12–13 almoço (2 fora); terça ausente o dia todo (4 fora).
insert into public.agenda_blocks (staff_id, period, kind) values
  ('52960000-0000-0000-0000-000000000003',
   tstzrange('2026-11-02 12:00'::timestamp at time zone 'Europe/Lisbon',
             '2026-11-02 13:00'::timestamp at time zone 'Europe/Lisbon'), 'lunch');
insert into public.time_off (staff_id, period, reason) values
  ('52960000-0000-0000-0000-000000000003',
   tstzrange('2026-11-03 00:00'::timestamp at time zone 'Europe/Lisbon',
             '2026-11-04 00:00'::timestamp at time zone 'Europe/Lisbon'), 'Formação');
insert into public.clients (id, full_name) values ('c2960000-0000-0000-0000-000000000001', 'Cliente Ocup');
-- Segunda: 09:00–10:00 concluída (2), 10:00 faltou (1), 10:30 desmarcou tarde (não conta).
insert into public.appointments (client_id, service_id, staff_id, starts_at, ends_at, price_cents,
                                 status, allow_outside_hours, allow_overlap) values
  ('c2960000-0000-0000-0000-000000000001', '5e296000-0000-0000-0000-000000000001', '52960000-0000-0000-0000-000000000003',
   '2026-11-02 09:00'::timestamp at time zone 'Europe/Lisbon', '2026-11-02 10:00'::timestamp at time zone 'Europe/Lisbon',
   3000, 'completed', true, true),
  ('c2960000-0000-0000-0000-000000000001', '5e296000-0000-0000-0000-000000000001', '52960000-0000-0000-0000-000000000003',
   '2026-11-02 10:00'::timestamp at time zone 'Europe/Lisbon', '2026-11-02 10:30'::timestamp at time zone 'Europe/Lisbon',
   3000, 'no_show', true, true),
  ('c2960000-0000-0000-0000-000000000001', '5e296000-0000-0000-0000-000000000001', '52960000-0000-0000-0000-000000000003',
   '2026-11-02 10:30'::timestamp at time zone 'Europe/Lisbon', '2026-11-02 11:00'::timestamp at time zone 'Europe/Lisbon',
   3000, 'cancelled_late', true, true);
-- Segunda 11:00–11:30: aula de Pilates do mesmo profissional (1).
insert into public.class_sessions (service_id, staff_id, resource_id, starts_at, ends_at, capacity) values
  ('5e296000-0000-0000-0000-000000000002', '52960000-0000-0000-0000-000000000003', '4e296000-0000-0000-0000-000000000001',
   '2026-11-02 11:00'::timestamp at time zone 'Europe/Lisbon', '2026-11-02 11:30'::timestamp at time zone 'Europe/Lisbon', 3);

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

-- Receção: sem reports.view.
select pg_temp.act_as('a2960000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ select public.report_occupancy('2026-11-02', '2026-11-08') $$,
  '42501', null, 'a receção não vê a ocupação');
reset role;

-- Administrador.
select pg_temp.act_as('a2960000-0000-0000-0000-000000000001');
set local role authenticated;
create temp table r as
  select e as row from jsonb_array_elements(public.report_occupancy('2026-11-02', '2026-11-08') -> 'staff') e
   where e ->> 'staff_id' = '52960000-0000-0000-0000-000000000003';
select is((select (row ->> 'slots')::int from r), 6, 'horário: 8 + 4 + (2 no dia fechado) − 2 almoço − 4 ausência = 6');
select is((select (row ->> 'off')::int from r), 6, 'fora: 2 do almoço + 4 da ausência');
select is((select (row ->> 'busy')::int from r), 4, 'ocupado: concluída (2) + falta (1) + aula (1); desmarcada tarde não');
select is((select (row ->> 'due')::int from r), 2, 'marcações que deviam acontecer: concluída e falta');
select is((select (row ->> 'no_show')::int from r), 1, 'uma falta');
select is((select (row ->> 'cancelled_late')::int from r), 1, 'uma desmarcação tarde');
select is((select row ->> 'staff_name' from r), 'ProO', 'com o nome curto do profissional');
select is(
  (select (g ->> 'busy')::int || '/' || (g ->> 'slots')
     from jsonb_array_elements(public.report_occupancy('2026-11-02', '2026-11-08', '52960000-0000-0000-0000-000000000003') -> 'grid') g
    where (g ->> 'weekday')::int = 1 and (g ->> 'hour')::int = 9),
  '2/2', 'grelha: segunda às 9 h, as duas meias horas ocupadas');
select is(
  (select count(*)::int
     from jsonb_array_elements(public.report_occupancy('2026-11-02', '2026-11-08', '52960000-0000-0000-0000-000000000003') -> 'grid') g
    where (g ->> 'weekday')::int in (2, 4)),
  0, 'grelha: terça (ausente) e quinta (fechado) não contam');
select is(
  (select jsonb_array_length(public.report_occupancy('2026-11-02', '2026-11-08', '52960000-0000-0000-0000-000000000003') -> 'staff')),
  1, 'só o profissional escolhido');
select throws_ok($$ select public.report_occupancy('2026-01-01', '2027-06-01') $$,
  '23514', null, 'período de mais de um ano é recusado');
reset role;

select * from finish();
rollback;

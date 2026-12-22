-- «Próxima vaga»: primeiras horas livres para um serviço (revisão de 22/12).
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email, email_confirmed_at) values
  ('a3110000-0000-0000-0000-000000000001', 'rececao@vaga.pt', now()),
  ('a3110000-0000-0000-0000-000000000002', 'fisio@vaga.pt', now());
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id, has_agenda) values
  ('53110000-0000-0000-0000-000000000001', 'a3110000-0000-0000-0000-000000000001', 'Receção Vaga', 'RecV', 'rececao@vaga.pt', 'reception', false),
  ('53110000-0000-0000-0000-000000000002', 'a3110000-0000-0000-0000-000000000002', 'Fisio Vaga', 'FisV', 'fisio@vaga.pt', 'clinician', true),
  ('53110000-0000-0000-0000-000000000003', null, 'Outro Vaga', 'OutV', 'outro@vaga.pt', 'clinician', true);
insert into public.services (id, discipline_id, name, duration_min, price_cents) values
  ('5e311000-0000-0000-0000-000000000001', 'physio', 'Fisio vaga', 30, 0);
insert into public.staff_services (staff_id, service_id) values
  ('53110000-0000-0000-0000-000000000002', '5e311000-0000-0000-0000-000000000001'),
  ('53110000-0000-0000-0000-000000000003', '5e311000-0000-0000-0000-000000000001');
insert into public.clients (id, full_name) values
  ('c3110000-0000-0000-0000-000000000001', 'Cliente Vaga');

-- Daqui a 3 dias: a Fisio trabalha 09:00–10:00; o Outro 11:00–11:30.
create temp table d as select (now() at time zone 'Europe/Lisbon')::date + 3 as day;
grant select on d to authenticated;
delete from public.clinic_closures where day = (select day from d);
insert into public.working_hours (staff_id, weekday, start_time, end_time)
select '53110000-0000-0000-0000-000000000002'::uuid, extract(isodow from day), time '09:00', time '10:00' from d
union all
select '53110000-0000-0000-0000-000000000003'::uuid, extract(isodow from day), time '11:00', time '11:30' from d;
-- Os outros dias da semana, ninguém trabalha (só conta o dia d).

-- 09:00–09:30 já ocupado.
insert into public.appointments (client_id, service_id, staff_id, starts_at, ends_at, status)
select 'c3110000-0000-0000-0000-000000000001', '5e311000-0000-0000-0000-000000000001',
       '53110000-0000-0000-0000-000000000002',
       (day + time '09:00') at time zone 'Europe/Lisbon', (day + time '09:30') at time zone 'Europe/Lisbon', 'confirmed'
  from d;

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

-- Receção: qualquer profissional; 09:30 da Fisio e 11:00 do Outro.
select pg_temp.act_as('a3110000-0000-0000-0000-000000000001');
set local role authenticated;
select results_eq(
  $$ select to_char(starts_at at time zone 'Europe/Lisbon', 'HH24:MI'), staff_id::text
       from public.agenda_next_slots('5e311000-0000-0000-0000-000000000001', null, 2) $$,
  $$ values ('09:30', '53110000-0000-0000-0000-000000000002'), ('11:00', '53110000-0000-0000-0000-000000000003') $$,
  'receção vê a primeira vaga de cada um, sem a hora ocupada');
select results_eq(
  $$ select staff_id::text from public.agenda_next_slots('5e311000-0000-0000-0000-000000000001', '53110000-0000-0000-0000-000000000003', 1) $$,
  $$ values ('53110000-0000-0000-0000-000000000003') $$,
  'com profissional escolhido só ele');
select is((select count(*)::int from public.agenda_next_slots('5e311000-0000-0000-0000-000000000001', null, 1)), 1,
  'limite respeitado');
reset role;

-- Profissional só com a própria agenda: só as suas horas; pedir as de outro é recusado.
select pg_temp.act_as('a3110000-0000-0000-0000-000000000002');
set local role authenticated;
select results_eq(
  $$ select distinct staff_id::text from public.agenda_next_slots('5e311000-0000-0000-0000-000000000001', null, 2) $$,
  $$ values ('53110000-0000-0000-0000-000000000002') $$,
  'profissional só vê as suas horas');
select throws_ok(
  $$ select * from public.agenda_next_slots('5e311000-0000-0000-0000-000000000001', '53110000-0000-0000-0000-000000000003', 1) $$,
  '42501', null, 'não vê as horas de outro');
reset role;

-- Anónimo não chama.
set local role anon;
select throws_ok(
  $$ select * from public.agenda_next_slots('5e311000-0000-0000-0000-000000000001', null, 2) $$,
  '42501', null, 'anónimo recusado');
reset role;

select * from finish();
rollback;

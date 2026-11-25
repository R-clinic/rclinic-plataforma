-- Agenda sem conflitos: a base de dados recusa sobreposições.
begin;
create extension if not exists pgtap with schema extensions;
select plan(36);

-- ---------------------------------------------------------------------------
-- Dados de teste (segunda-feira, 11 de janeiro de 2027)
-- ---------------------------------------------------------------------------
insert into public.staff_members (id, full_name, display_name, email, role_id) values
  ('51000000-0000-0000-0000-000000000001', 'Rodrigo T', 'Rodrigo', 'r@t.pt', 'clinician'),
  ('51000000-0000-0000-0000-000000000002', 'Marta T',   'Marta',   'm@t.pt', 'clinician'),
  ('51000000-0000-0000-0000-000000000003', 'Ana T',     'Ana',     'a@t.pt', 'clinician'),
  ('51000000-0000-0000-0000-000000000004', 'Bruno T',   'Bruno',   'b@t.pt', 'clinician'),
  ('51000000-0000-0000-0000-000000000005', 'Carla T',   'Carla',   'c@t.pt', 'clinician');

insert into public.working_hours (staff_id, weekday, start_time, end_time)
select s.id, d, '08:00', '20:00' from public.staff_members s, generate_series(1, 6) d
 where s.email like '%@t.pt';

-- Serviços: individual (gabinetes + ginásio), ginásio em paralelo (até 2), com intervalo.
insert into public.services (id, discipline_id, name, duration_min, max_parallel, buffer_min) values
  ('5e100000-0000-0000-0000-000000000001', 'physio', 'T individual', 45, 1, 0),
  ('5e100000-0000-0000-0000-000000000002', 'physio', 'T ginásio',    45, 2, 0),
  ('5e100000-0000-0000-0000-000000000003', 'physio', 'T com intervalo', 45, 1, 15);

insert into public.service_resources (service_id, resource_id)
select '5e100000-0000-0000-0000-000000000001', id from public.resources where name in ('Gabinete 1', 'Gabinete 2', 'Gabinete 3', 'Ginásio');
insert into public.service_resources (service_id, resource_id)
select '5e100000-0000-0000-0000-000000000002', id from public.resources where name = 'Ginásio';
insert into public.service_resources (service_id, resource_id)
select '5e100000-0000-0000-0000-000000000003', id from public.resources where name in ('Gabinete 1', 'Gabinete 2');

insert into public.staff_services (staff_id, service_id)
select s.id, v.id from public.staff_members s, public.services v
 where s.email like '%@t.pt' and v.name like 'T %';

insert into public.clients (id, full_name) values ('c1000000-0000-0000-0000-000000000001', 'Cliente T');

-- Atalho para marcar: (profissional, serviço, sala, início, fim) em hora de Lisboa.
create function pg_temp.book(p_staff int, p_service int, p_room text, p_from text, p_to text,
                             p_outside boolean default false, p_overlap boolean default false,
                             p_source text default 'staff')
returns uuid language sql as $$
  insert into public.appointments (client_id, service_id, staff_id, resource_id, starts_at, ends_at,
                                   allow_outside_hours, allow_overlap, source)
  values ('c1000000-0000-0000-0000-000000000001',
          ('5e100000-0000-0000-0000-00000000000' || p_service)::uuid,
          ('51000000-0000-0000-0000-00000000000' || p_staff)::uuid,
          (select id from public.resources where name = p_room),
          (p_from || ' Europe/Lisbon')::timestamptz,
          (p_to || ' Europe/Lisbon')::timestamptz,
          p_outside, p_overlap, p_source::public.appointment_source)
  returning id;
$$;

-- ---------------------------------------------------------------------------
-- Profissional e sala
-- ---------------------------------------------------------------------------
select lives_ok($$ select pg_temp.book(1, 1, 'Gabinete 1', '2027-01-11 10:00', '2027-01-11 10:45') $$,
  'marcação normal é aceite');
select throws_ok($$ select pg_temp.book(1, 1, 'Gabinete 2', '2027-01-11 10:30', '2027-01-11 11:15') $$,
  '23P01', null, 'o mesmo profissional não pode ter duas marcações sobrepostas');
select throws_ok($$ select pg_temp.book(2, 1, 'Gabinete 1', '2027-01-11 10:30', '2027-01-11 11:15') $$,
  '23P01', null, 'o mesmo gabinete não pode ter duas marcações sobrepostas');
select lives_ok($$ select pg_temp.book(2, 1, 'Gabinete 2', '2027-01-11 10:30', '2027-01-11 11:15') $$,
  'outro profissional noutro gabinete é aceite');
select lives_ok($$ select pg_temp.book(1, 1, 'Gabinete 1', '2027-01-11 10:45', '2027-01-11 11:30') $$,
  'marcações seguidas (uma acaba quando a outra começa) são aceites');

-- Cancelar liberta a hora.
update public.appointments set status = 'cancelled_on_time'
 where staff_id = '51000000-0000-0000-0000-000000000001' and starts_at = '2027-01-11 10:00 Europe/Lisbon';
select isnt((select cancelled_at from public.appointments
              where staff_id = '51000000-0000-0000-0000-000000000001' and starts_at = '2027-01-11 10:00 Europe/Lisbon'),
            null, 'cancelar regista a hora do cancelamento');
select lives_ok($$ select pg_temp.book(1, 1, 'Gabinete 1', '2027-01-11 10:00', '2027-01-11 10:45') $$,
  'depois de cancelar, a hora fica livre');

-- Reagendar para cima de outra marcação é recusado.
select throws_ok(
  $$ update public.appointments
        set starts_at = '2027-01-11 10:15 Europe/Lisbon', ends_at = '2027-01-11 11:00 Europe/Lisbon'
      where staff_id = '51000000-0000-0000-0000-000000000001'
        and starts_at = '2027-01-11 10:45 Europe/Lisbon' $$,
  '23P01', null, 'reagendar para um horário ocupado é recusado');

-- ---------------------------------------------------------------------------
-- Intervalo depois da sessão
-- ---------------------------------------------------------------------------
select lives_ok($$ select pg_temp.book(3, 3, 'Gabinete 1', '2027-01-11 12:00', '2027-01-11 12:45') $$,
  'serviço com 15 min de intervalo é aceite');
select throws_ok($$ select pg_temp.book(3, 1, 'Gabinete 2', '2027-01-11 12:50', '2027-01-11 13:35') $$,
  '23P01', null, 'não se marca durante o intervalo depois da sessão');
select lives_ok($$ select pg_temp.book(3, 1, 'Gabinete 2', '2027-01-11 13:00', '2027-01-11 13:45') $$,
  'depois do intervalo já se marca');

-- ---------------------------------------------------------------------------
-- Paralelo (até 2 utentes) e capacidade do ginásio (4)
-- ---------------------------------------------------------------------------
select lives_ok($$ select pg_temp.book(3, 2, 'Ginásio', '2027-01-11 15:00', '2027-01-11 15:45') $$, 'ginásio: 1.º utente da Ana');
select lives_ok($$ select pg_temp.book(3, 2, 'Ginásio', '2027-01-11 15:15', '2027-01-11 16:00') $$, 'ginásio: 2.º utente da Ana em paralelo');
select throws_ok($$ select pg_temp.book(3, 2, 'Ginásio', '2027-01-11 15:30', '2027-01-11 16:15') $$,
  '23P01', null, 'ginásio: 3.º utente da Ana ao mesmo tempo é recusado (limite 2)');
select lives_ok($$ select pg_temp.book(4, 2, 'Ginásio', '2027-01-11 15:00', '2027-01-11 15:45') $$, 'ginásio: 3.ª pessoa (Bruno)');
select lives_ok($$ select pg_temp.book(4, 2, 'Ginásio', '2027-01-11 15:00', '2027-01-11 15:45') $$, 'ginásio: 4.ª pessoa (Bruno)');
select throws_ok($$ select pg_temp.book(5, 2, 'Ginásio', '2027-01-11 15:30', '2027-01-11 16:15') $$,
  '23P01', null, 'ginásio cheio (4 pessoas): a 5.ª é recusada');
select throws_ok($$ select pg_temp.book(3, 1, 'Gabinete 3', '2027-01-11 15:15', '2027-01-11 16:00') $$,
  '23P01', null, 'consulta individual por cima de sessões em paralelo é recusada');

-- ---------------------------------------------------------------------------
-- Horário, ausências, encerramentos e regras do serviço
-- ---------------------------------------------------------------------------
select throws_ok($$ select pg_temp.book(1, 1, 'Gabinete 3', '2027-01-11 07:00', '2027-01-11 07:45') $$,
  '23514', null, 'fora do horário de trabalho é recusado');
select lives_ok($$ select pg_temp.book(1, 1, 'Gabinete 3', '2027-01-11 07:00', '2027-01-11 07:45', true) $$,
  'fora do horário com autorização explícita é aceite');

insert into public.time_off (staff_id, period, reason)
values ('51000000-0000-0000-0000-000000000005', '[2027-01-12 00:00 Europe/Lisbon, 2027-01-13 00:00 Europe/Lisbon)', 'Férias');
select throws_ok($$ select pg_temp.book(5, 1, 'Gabinete 3', '2027-01-12 10:00', '2027-01-12 10:45') $$,
  '23P01', null, 'não se marca durante uma ausência');
select throws_ok(
  $$ insert into public.time_off (staff_id, period, reason)
     values ('51000000-0000-0000-0000-000000000001', '[2027-01-11 09:00 Europe/Lisbon, 2027-01-11 12:00 Europe/Lisbon)', 'Formação') $$,
  '23P01', null, 'não se cria uma ausência por cima de marcações existentes');

insert into public.clinic_closures (day, reason) values ('2027-01-13', 'Feriado (teste)');
select throws_ok($$ select pg_temp.book(1, 1, 'Gabinete 1', '2027-01-13 10:00', '2027-01-13 10:45') $$,
  '23514', null, 'não se marca num dia de encerramento');

select throws_ok($$ select pg_temp.book(1, 1, 'Sauna', '2027-01-14 10:00', '2027-01-14 10:45') $$,
  '23514', null, 'sala que não serve para o serviço é recusada');
select throws_ok($$ select pg_temp.book(1, 1, null, '2027-01-14 10:00', '2027-01-14 10:45') $$,
  '23514', null, 'serviço que precisa de sala sem sala é recusado');

-- ---------------------------------------------------------------------------
-- Mudança de hora (29 de março de 2027: Lisboa passa a UTC+1)
-- ---------------------------------------------------------------------------
select lives_ok($$ select pg_temp.book(2, 1, 'Gabinete 2', '2027-03-29 08:00', '2027-03-29 08:45') $$,
  'mudança de hora: 08:00 de Lisboa é dentro do horário');
select throws_ok($$ select pg_temp.book(2, 1, 'Gabinete 2', '2027-03-29 07:30', '2027-03-29 08:15') $$,
  '23514', null, 'mudança de hora: 07:30 de Lisboa continua fora do horário');

-- ---------------------------------------------------------------------------
-- Sobreposição forçada pela equipa (terça, 2 de fevereiro de 2027)
-- ---------------------------------------------------------------------------
select lives_ok($$ select pg_temp.book(1, 1, 'Gabinete 1', '2027-02-02 10:00', '2027-02-02 10:45') $$,
  'sobreposição: primeira marcação normal');
select lives_ok($$ select pg_temp.book(1, 1, 'Gabinete 2', '2027-02-02 10:15', '2027-02-02 11:00', false, true) $$,
  'a equipa pode marcar o mesmo profissional por cima de outra marcação');
select throws_ok($$ select pg_temp.book(1, 1, 'Gabinete 3', '2027-02-02 10:30', '2027-02-02 11:15', false, true, 'portal') $$,
  '23514', null, 'pelo portal nunca se pode forçar uma sobreposição');
select throws_ok($$ select pg_temp.book(1, 1, 'Gabinete 3', '2027-02-02 10:30', '2027-02-02 11:15', false, false, 'portal') $$,
  '23P01', null, 'o portal vê o profissional ocupado (incluindo a marcação forçada)');
select throws_ok($$ select pg_temp.book(2, 1, 'Gabinete 2', '2027-02-02 10:30', '2027-02-02 11:15', false, true) $$,
  '23P01', null, 'forçar a sobreposição do profissional não liberta a sala ocupada');
select throws_ok($$ select pg_temp.book(1, 1, 'Gabinete 1', '2027-02-02 10:30', '2027-02-02 11:15', false, true) $$,
  '23P01', null, 'sobreposição: dois utentes do mesmo profissional nunca no mesmo gabinete');
select lives_ok(
  $$ select pg_temp.book(5, 1, 'Ginásio', '2027-02-02 16:00', '2027-02-02 16:45');
     select pg_temp.book(5, 1, 'Ginásio', '2027-02-02 16:00', '2027-02-02 16:45', false, true) $$,
  'sobreposição: dois utentes do mesmo profissional no ginásio é permitido');
insert into public.time_off (staff_id, period, reason)
values ('51000000-0000-0000-0000-000000000004', '[2027-02-02 14:00 Europe/Lisbon, 2027-02-02 18:00 Europe/Lisbon)', 'Formação');
select throws_ok($$ select pg_temp.book(4, 1, 'Gabinete 3', '2027-02-02 15:00', '2027-02-02 15:45', false, true) $$,
  '23P01', null, 'nem forçando se marca durante uma ausência');

-- ---------------------------------------------------------------------------
-- Proteção 2: mesmo sem o trigger, o Postgres recusa sobreposições exclusivas
-- ---------------------------------------------------------------------------
alter table public.occupancy disable trigger occupancy_check;
select throws_ok(
  $$ insert into public.occupancy (source_type, source_id, staff_id, period)
     values ('appointment', gen_random_uuid(), '51000000-0000-0000-0000-000000000004',
             '[2027-02-01 10:00Z, 2027-02-01 11:00Z)'),
            ('appointment', gen_random_uuid(), '51000000-0000-0000-0000-000000000004',
             '[2027-02-01 10:30Z, 2027-02-01 11:30Z)') $$,
  '23P01', null, 'a regra de exclusão do Postgres apanha sobreposições mesmo sem o trigger');
alter table public.occupancy enable trigger occupancy_check;

select * from finish();
rollback;

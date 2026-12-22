-- Lista «Contactar»: faltas e desmarcações tardias dos últimos 7 dias ainda sem contacto.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email) values
  ('a3120000-0000-0000-0000-000000000001', 'rec@contactar.pt'),
  ('a3120000-0000-0000-0000-000000000002', 'pro@contactar.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('53120000-0000-0000-0000-000000000001', 'a3120000-0000-0000-0000-000000000001', 'Rec Contactar', 'RecC', 'rec@contactar.pt', 'reception'),
  ('53120000-0000-0000-0000-000000000002', 'a3120000-0000-0000-0000-000000000002', 'Pro Contactar', 'ProC', 'pro@contactar.pt', 'clinician');
insert into public.services (id, discipline_id, name, duration_min, price_cents) values
  ('5e312000-0000-0000-0000-000000000001', 'physio', 'Fisio Contactar', 60, 3000);
insert into public.staff_services (staff_id, service_id) values
  ('53120000-0000-0000-0000-000000000002', '5e312000-0000-0000-0000-000000000001');
insert into public.clients (id, full_name) values
  ('c3120000-0000-0000-0000-000000000001', 'Ana Contactar'),
  ('c3120000-0000-0000-0000-000000000002', 'Bruno Contactar'),
  ('c3120000-0000-0000-0000-000000000003', 'Carla Contactar');
-- 1: Ana faltou ontem. 2: Bruno desmarcou tarde ontem e já tem outra daqui a 3 dias (4).
-- 3: Carla faltou há 10 dias (já saiu da lista). 5: Carla concluída ontem (não entra).
insert into public.appointments (id, client_id, service_id, staff_id, starts_at, ends_at, price_cents,
                                 status, allow_outside_hours, allow_overlap) values
  ('ab312000-0000-0000-0000-000000000001', 'c3120000-0000-0000-0000-000000000001', '5e312000-0000-0000-0000-000000000001',
   '53120000-0000-0000-0000-000000000002', date_trunc('hour', now()) - interval '1 day',
   date_trunc('hour', now()) - interval '23 hours', 3000, 'no_show', true, true),
  ('ab312000-0000-0000-0000-000000000002', 'c3120000-0000-0000-0000-000000000002', '5e312000-0000-0000-0000-000000000001',
   '53120000-0000-0000-0000-000000000002', date_trunc('hour', now()) - interval '26 hours',
   date_trunc('hour', now()) - interval '25 hours', 3000, 'cancelled_late', true, true),
  ('ab312000-0000-0000-0000-000000000003', 'c3120000-0000-0000-0000-000000000003', '5e312000-0000-0000-0000-000000000001',
   '53120000-0000-0000-0000-000000000002', date_trunc('hour', now()) - interval '10 days',
   date_trunc('hour', now()) - interval '10 days' + interval '1 hour', 3000, 'no_show', true, true),
  ('ab312000-0000-0000-0000-000000000004', 'c3120000-0000-0000-0000-000000000002', '5e312000-0000-0000-0000-000000000001',
   '53120000-0000-0000-0000-000000000002', date_trunc('hour', now()) + interval '3 days',
   date_trunc('hour', now()) + interval '3 days 1 hour', 3000, 'confirmed', true, true),
  ('ab312000-0000-0000-0000-000000000005', 'c3120000-0000-0000-0000-000000000003', '5e312000-0000-0000-0000-000000000001',
   '53120000-0000-0000-0000-000000000002', date_trunc('hour', now()) - interval '28 hours',
   date_trunc('hour', now()) - interval '27 hours', 3000, 'completed', true, true);

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

select pg_temp.act_as('a3120000-0000-0000-0000-000000000001');
set local role authenticated;

select results_eq(
  $$ select appointment_id from public.no_show_followups() where client_name like '%Contactar' order by starts_at $$,
  $$ values ('ab312000-0000-0000-0000-000000000002'::uuid), ('ab312000-0000-0000-0000-000000000001'::uuid) $$,
  'receção: faltas e desmarcações tardias dos últimos 7 dias');
select is((select next_starts_at from public.no_show_followups() where client_id = 'c3120000-0000-0000-0000-000000000002'),
  date_trunc('hour', now()) + interval '3 days', 'mostra a próxima marcação do cliente');

-- «Não atendeu» fica registado e o cliente continua na lista.
select lives_ok($$ select public.no_show_contact_add('ab312000-0000-0000-0000-000000000001', 'no_answer') $$,
  'regista «Não atendeu»');
select is((select attempts from public.no_show_followups() where appointment_id = 'ab312000-0000-0000-0000-000000000001'),
  1, 'continua na lista, com 1 tentativa');
select is((select last_attempt_by from public.no_show_followups() where appointment_id = 'ab312000-0000-0000-0000-000000000001'),
  'RecC', 'com quem tentou');

select lives_ok($$ select public.no_show_contact_add('ab312000-0000-0000-0000-000000000001', 'called') $$,
  'regista «Liguei»');
select is((select count(*)::int from public.no_show_followups() where appointment_id = 'ab312000-0000-0000-0000-000000000001'),
  0, 'depois de contactado sai da lista');
select is((select count(*)::int from public.no_show_contact_state(array['ab312000-0000-0000-0000-000000000001']::uuid[])),
  2, 'a janela da marcação vê os dois registos');

select throws_ok($$ select public.no_show_contact_add('ab312000-0000-0000-0000-000000000005', 'called') $$,
  '23514', null, 'só em faltas e desmarcações tardias');

-- Profissional sem `agenda.manage`: não vê a lista nem regista.
reset role;
select pg_temp.act_as('a3120000-0000-0000-0000-000000000002');
set local role authenticated;
select is((select count(*)::int from public.no_show_followups()), 0, 'profissional não vê a lista');
select throws_ok($$ select public.no_show_contact_add('ab312000-0000-0000-0000-000000000002', 'called') $$,
  '42501', null, 'profissional não regista');

select * from finish();
rollback;

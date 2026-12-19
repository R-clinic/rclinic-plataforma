-- Controlo de faltas: contagem (faltas e desmarcações tardias no período), só para a equipa,
-- e bloqueio opcional das marcações online (desligado por omissão; a equipa marca sempre).
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email) values
  ('a2910000-0000-0000-0000-000000000001', 'pro@faltas.pt'),
  ('a2910000-0000-0000-0000-000000000002', 'cliente@faltas.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('52910000-0000-0000-0000-000000000001', 'a2910000-0000-0000-0000-000000000001', 'Pro Faltas', 'ProF', 'pro@faltas.pt', 'clinician');
insert into public.services (id, discipline_id, name, duration_min, price_cents) values
  ('5e291000-0000-0000-0000-000000000001', 'physio', 'Fisio Faltas', 60, 3000);
insert into public.staff_services (staff_id, service_id) values
  ('52910000-0000-0000-0000-000000000001', '5e291000-0000-0000-0000-000000000001');
insert into public.clients (id, full_name, user_id) values
  ('c2910000-0000-0000-0000-000000000001', 'Ana Faltas', 'a2910000-0000-0000-0000-000000000002'),
  ('c2910000-0000-0000-0000-000000000002', 'Bruno Cumpridor', null);

create function pg_temp.appt(p_id uuid, p_client uuid, p_days int, p_status text, p_source text default 'staff')
returns void language sql as $$
  insert into public.appointments (id, client_id, service_id, staff_id, starts_at, ends_at, price_cents,
                                   status, source, allow_outside_hours, allow_overlap)
  values (p_id, p_client, '5e291000-0000-0000-0000-000000000001', '52910000-0000-0000-0000-000000000001',
          date_trunc('hour', now()) + make_interval(days => p_days),
          date_trunc('hour', now()) + make_interval(days => p_days) + interval '1 hour',
          3000, p_status::public.appointment_status, p_source::public.appointment_source, true, p_source = 'staff');
$$;
create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

-- Ana: 2 faltas e 1 desmarcação tardia nos últimos 6 meses, 1 falta antiga (8 meses), 1 concluída.
select pg_temp.appt('ab291000-0000-0000-0000-000000000001', 'c2910000-0000-0000-0000-000000000001', -10, 'no_show');
select pg_temp.appt('ab291000-0000-0000-0000-000000000002', 'c2910000-0000-0000-0000-000000000001', -40, 'no_show');
select pg_temp.appt('ab291000-0000-0000-0000-000000000003', 'c2910000-0000-0000-0000-000000000001', -20, 'cancelled_late');
select pg_temp.appt('ab291000-0000-0000-0000-000000000004', 'c2910000-0000-0000-0000-000000000001', -240, 'no_show');
select pg_temp.appt('ab291000-0000-0000-0000-000000000005', 'c2910000-0000-0000-0000-000000000001', -5, 'completed');
select pg_temp.appt('ab291000-0000-0000-0000-000000000006', 'c2910000-0000-0000-0000-000000000002', -5, 'completed');

-- 1. Contagem ---------------------------------------------------------------------------------
select pg_temp.act_as('a2910000-0000-0000-0000-000000000001');
set local role authenticated;
select results_eq(
  $$ select client_id, no_shows, late_cancels, months::int from public.client_attendance(
       array['c2910000-0000-0000-0000-000000000001', 'c2910000-0000-0000-0000-000000000002']::uuid[]) $$,
  $$ values ('c2910000-0000-0000-0000-000000000001'::uuid, 2, 1, 6) $$,
  'equipa: 2 faltas e 1 desmarcação tardia nos últimos 6 meses; quem não falta não aparece');
reset role;
update public.portal_settings set no_show_months = 12;
set local role authenticated;
select is((select no_shows from public.client_attendance(array['c2910000-0000-0000-0000-000000000001']::uuid[])), 3,
  'com 12 meses conta também a falta antiga');
reset role;
update public.portal_settings set no_show_months = 6;

-- O cliente (sem ser da equipa) e o anónimo não leem.
select pg_temp.act_as('a2910000-0000-0000-0000-000000000002');
set local role authenticated;
select is((select count(*)::int from public.client_attendance(array['c2910000-0000-0000-0000-000000000001']::uuid[])), 0,
  'o próprio cliente não vê a contagem');
reset role;
set local role anon;
select throws_ok($$ select * from public.client_attendance(array['c2910000-0000-0000-0000-000000000001']::uuid[]) $$,
  '42501', null, 'anónimo não pode chamar');
reset role;
select set_config('request.jwt.claims', '', true);

-- 2. Bloqueio online desligado por omissão -------------------------------------------------------
select is((select no_show_block from public.portal_settings), null, 'bloqueio desligado por omissão');
select lives_ok($$ select pg_temp.appt('ab291000-0000-0000-0000-000000000010', 'c2910000-0000-0000-0000-000000000001', 3, 'confirmed', 'portal') $$,
  'desligado: marca online mesmo com faltas');

-- 3. Bloqueio ligado ------------------------------------------------------------------------------
update public.portal_settings set no_show_block = 2;
select throws_ok($$ select pg_temp.appt('ab291000-0000-0000-0000-000000000011', 'c2910000-0000-0000-0000-000000000001', 4, 'confirmed', 'portal') $$,
  null, 'Por causa de faltas recentes, as marcações são feitas pela receção. Ligue-nos para marcar.',
  'com 2 faltas e limite 2: o portal recusa');
select lives_ok($$ select pg_temp.appt('ab291000-0000-0000-0000-000000000012', 'c2910000-0000-0000-0000-000000000001', 5, 'confirmed', 'staff') $$,
  'a equipa continua a marcar');
select lives_ok($$ select pg_temp.appt('ab291000-0000-0000-0000-000000000013', 'c2910000-0000-0000-0000-000000000002', 6, 'confirmed', 'portal') $$,
  'quem não falta marca online');
update public.portal_settings set no_show_block = 3;
select lives_ok($$ select pg_temp.appt('ab291000-0000-0000-0000-000000000014', 'c2910000-0000-0000-0000-000000000001', 7, 'confirmed', 'portal') $$,
  'desmarcações tardias não contam para o bloqueio (2 faltas < 3)');
-- Mudar uma marcação existente (não é marcação nova) não é bloqueado.
update public.portal_settings set no_show_block = 1;
select lives_ok($$ update public.appointments set internal_note = 'x' where id = 'ab291000-0000-0000-0000-000000000010' $$,
  'só bloqueia marcações novas');
select throws_ok($$ update public.portal_settings set no_show_block = 0 $$, '23514', null, 'limite tem de ser ≥ 1');

select * from finish();
rollback;

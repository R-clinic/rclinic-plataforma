-- Mensagens: especialidades e profissionais sem lembretes.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into auth.users (id, email) values ('a1610000-0000-0000-0000-000000000001', 'adm@filtro.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('51610000-0000-0000-0000-000000000001', 'a1610000-0000-0000-0000-000000000001', 'Adm F', 'AdmF', 'adm@filtro.pt', 'admin'),
  ('51610000-0000-0000-0000-000000000002', null, 'Fisio F', 'FisF', 'fis@filtro.pt', 'clinician'),
  ('51610000-0000-0000-0000-000000000003', null, 'Psi F', 'PsiF', 'psi@filtro.pt', 'clinician');
insert into public.services (id, discipline_id, name, duration_min) values
  ('5e161000-0000-0000-0000-000000000001', 'physio', 'Fisio Filtro', 45),
  ('5e161000-0000-0000-0000-000000000002', 'psychology', 'Psi Filtro', 45);
insert into public.staff_services (staff_id, service_id) values
  ('51610000-0000-0000-0000-000000000002', '5e161000-0000-0000-0000-000000000001'),
  ('51610000-0000-0000-0000-000000000003', '5e161000-0000-0000-0000-000000000002');
insert into public.clients (id, full_name, phone_e164) values
  ('c1610000-0000-0000-0000-000000000001', 'Filtro Um', '+351912100001');

select set_config('request.jwt.claims',
  json_build_object('sub', 'a1610000-0000-0000-0000-000000000001', 'role', 'authenticated')::text, true);
create function pg_temp.book(p_staff uuid, p_service uuid, p_hour int)
returns uuid language sql as $$
  insert into public.appointments (client_id, service_id, staff_id, starts_at, ends_at, allow_outside_hours, allow_overlap)
  values ('c1610000-0000-0000-0000-000000000001', p_service, p_staff,
          ('2031-07-02 ' || p_hour || ':00')::timestamp at time zone 'Europe/Lisbon',
          ('2031-07-02 ' || p_hour || ':45')::timestamp at time zone 'Europe/Lisbon', true, true)
  returning id;
$$;
create table pg_temp.ids (k text primary key, v uuid);
insert into pg_temp.ids values
  ('fisio', pg_temp.book('51610000-0000-0000-0000-000000000002', '5e161000-0000-0000-0000-000000000001', 9)),
  ('psi',   pg_temp.book('51610000-0000-0000-0000-000000000003', '5e161000-0000-0000-0000-000000000002', 11));

-- Psicologia sem lembretes.
update public.message_settings set reminder_skip_disciplines = array['psychology'], reminder_send_time = '10:00';
select is(private.enqueue_reminders('2031-07-01 10:30'::timestamp at time zone 'Europe/Lisbon'), 1,
  'só a fisioterapia recebe');
select is((select count(*)::int from public.message_outbox where appointment_id = (select v from pg_temp.ids where k = 'psi')), 0,
  'psicologia: nada');

-- O fisioterapeuta deixa de mandar lembretes depois de a mensagem estar na fila → não sai.
update public.message_settings set reminder_skip_staff = array['51610000-0000-0000-0000-000000000002'::uuid];
select is_empty($$ select * from public.messages_claim(50, '2031-07-01 10:35'::timestamp at time zone 'Europe/Lisbon') $$,
  'nada sai');
select is((select status::text from public.message_outbox where appointment_id = (select v from pg_temp.ids where k = 'fisio')),
  'skipped', 'fica como não enviada');

-- O administrador muda as listas pela app.
set local role authenticated;
update public.message_settings set reminder_skip_disciplines = '{}', reminder_skip_staff = '{}';
reset role;
select is((select cardinality(reminder_skip_disciplines) + cardinality(reminder_skip_staff) from public.message_settings), 0,
  'o administrador limpa as listas');

select * from finish();
rollback;

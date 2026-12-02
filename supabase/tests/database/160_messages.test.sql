-- Fase 4: consentimentos por finalidade, definições, lembretes na véspera depois da hora
-- definida, avisos de vaga do Pilates, fila de envio só para o servidor.
begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

insert into auth.users (id, email) values
  ('a1600000-0000-0000-0000-000000000001', 'adm@msg.pt'),
  ('a1600000-0000-0000-0000-000000000002', 'rec@msg.pt'),
  ('a1600000-0000-0000-0000-000000000004', 'cli@msg.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('51600000-0000-0000-0000-000000000001', 'a1600000-0000-0000-0000-000000000001', 'Adm Msg', 'AdmM', 'adm@msg.pt', 'admin'),
  ('51600000-0000-0000-0000-000000000002', 'a1600000-0000-0000-0000-000000000002', 'Rec Msg', 'RecM', 'rec@msg.pt', 'reception'),
  ('51600000-0000-0000-0000-000000000003', null, 'Pro Msg', 'ProM', 'pro@msg.pt', 'clinician');
insert into public.services (id, discipline_id, name, duration_min, price_cents) values
  ('5e160000-0000-0000-0000-000000000001', 'physio', 'Fisio Msg', 60, 4000);
insert into public.staff_services (staff_id, service_id) values
  ('51600000-0000-0000-0000-000000000003', '5e160000-0000-0000-0000-000000000001');
insert into public.clients (id, full_name, phone_e164, email, user_id) values
  ('c1600000-0000-0000-0000-000000000001', 'Ana Mensagens', '+351912000001', 'ana@msg.pt', 'a1600000-0000-0000-0000-000000000004'),
  ('c1600000-0000-0000-0000-000000000002', 'Beto Fixo', '+351234000002', null, null),
  ('c1600000-0000-0000-0000-000000000003', 'Carla Recusa', '+351912000003', 'carla@msg.pt', null);

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;
create function pg_temp.book(p_client uuid, p_hour int)
returns uuid language sql as $$
  insert into public.appointments (client_id, service_id, staff_id, starts_at, ends_at, price_cents,
                                   allow_outside_hours, allow_overlap)
  values (p_client, '5e160000-0000-0000-0000-000000000001', '51600000-0000-0000-0000-000000000003',
          ('2031-06-11 ' || p_hour || ':00')::timestamp at time zone 'Europe/Lisbon',
          ('2031-06-11 ' || p_hour || ':45')::timestamp at time zone 'Europe/Lisbon',
          4000, true, true)
  returning id;
$$;
create table pg_temp.ids (k text primary key, v uuid);
grant all on pg_temp.ids to authenticated;

select is((select schedule from cron.job where jobname = 'mensagens'), '*/5 * * * *',
  'tarefa automática de 5 em 5 minutos');
select is((select reminder_send_time from public.message_settings), '10:00'::time, 'hora por omissão: 10:00');

-- Definições: a receção lê mas não muda; o administrador muda.
select pg_temp.act_as('a1600000-0000-0000-0000-000000000002');
set local role authenticated;
select is((select count(*)::int from public.message_settings), 1, 'a receção lê as definições');
update public.message_settings set reminder_send_time = '08:00';
reset role;
select is((select reminder_send_time from public.message_settings), '10:00'::time, 'a receção não muda a hora');
select pg_temp.act_as('a1600000-0000-0000-0000-000000000001');
set local role authenticated;
update public.message_settings set reminder_send_time = '11:30';
reset role;
select is((select reminder_send_time from public.message_settings), '11:30'::time, 'o administrador muda a hora');

-- Consentimentos: lembretes sim por omissão, o resto não.
select pg_temp.act_as('a1600000-0000-0000-0000-000000000002');
set local role authenticated;
select is((select granted from public.client_consent_state('c1600000-0000-0000-0000-000000000001')
            where purpose = 'reminders'), true, 'lembretes: sim por omissão');
select is((select granted from public.client_consent_state('c1600000-0000-0000-0000-000000000001')
            where purpose = 'marketing_sms'), false, 'promoções: não por omissão');
select lives_ok($$ insert into public.client_consents (client_id, purpose, granted, source)
  values ('c1600000-0000-0000-0000-000000000001', 'marketing_sms', true, 'paper') $$,
  'a receção regista um consentimento em papel');
select is((select recorded_by_name from public.client_consent_state('c1600000-0000-0000-0000-000000000001')
            where purpose = 'marketing_sms'), 'RecM', 'fica quem registou');
select throws_ok($$ insert into public.client_consents (client_id, purpose, granted, source)
  values ('c1600000-0000-0000-0000-000000000001', 'surveys', true, 'portal') $$, '42501', null,
  'a equipa não regista como se fosse o cliente no portal');
insert into public.client_consents (client_id, purpose, granted, source)
  values ('c1600000-0000-0000-0000-000000000003', 'reminders', false, 'reception');
select throws_ok($$ select * from public.message_log(10, null) $$, '42501', null,
  'a receção não vê o registo de todos os envios');
reset role;
select throws_ok($$ update public.client_consents set granted = false $$, '23514', null,
  'consentimentos não se alteram');

-- Portal: o próprio cliente muda as preferências (não as fotografias).
select pg_temp.act_as('a1600000-0000-0000-0000-000000000004');
set local role authenticated;
select lives_ok($$ select public.portal_set_message_pref('marketing_email', true) $$, 'cliente aceita emails de promoções');
select is((select granted from public.portal_message_prefs() where purpose = 'marketing_email'), true,
  'preferência gravada');
select throws_ok($$ select public.portal_set_message_pref('photos', true) $$, '23514', null,
  'fotografias só na clínica');
reset role;

-- Lembretes para 11/06/2031 preparados a 10/06 depois das 11:30.
select pg_temp.act_as('a1600000-0000-0000-0000-000000000001');
insert into pg_temp.ids values
  ('ana', pg_temp.book('c1600000-0000-0000-0000-000000000001', 9)),
  ('beto', pg_temp.book('c1600000-0000-0000-0000-000000000002', 10)),
  ('carla', pg_temp.book('c1600000-0000-0000-0000-000000000003', 11)),
  ('cancel', pg_temp.book('c1600000-0000-0000-0000-000000000001', 15));
update public.appointments set status = 'cancelled_on_time', cancelled_at = now()
 where id = (select v from pg_temp.ids where k = 'cancel');

select is(private.enqueue_reminders('2031-06-10 11:00'::timestamp at time zone 'Europe/Lisbon'), 0,
  'antes da hora: nada');
select is(private.enqueue_reminders('2031-06-10 11:45'::timestamp at time zone 'Europe/Lisbon'), 2,
  'depois da hora: SMS + email da Ana');
select is((select array_agg(channel::text order by channel) from public.message_outbox
            where appointment_id = (select v from pg_temp.ids where k = 'ana')), array['sms', 'email'],
  'Ana: SMS e email');
select is((select count(*)::int from public.message_outbox
            where appointment_id in (select v from pg_temp.ids where k in ('beto', 'carla', 'cancel'))), 0,
  'telefone fixo, quem recusou e marcações canceladas: nada');
select is(private.enqueue_reminders('2031-06-10 14:00'::timestamp at time zone 'Europe/Lisbon'), 0,
  'não repete');

-- Envio: só o servidor. SMS não sai à noite; emails sim.
select is((select count(*)::int from public.messages_claim(50, '2031-06-10 22:00'::timestamp at time zone 'Europe/Lisbon')
            where channel = 'sms'), 0, 'SMS não saem às 22:00');
select is((select status::text from public.message_outbox
            where appointment_id = (select v from pg_temp.ids where k = 'ana') and channel = 'email'), 'sending',
  'o email foi reservado');
select is((select first_name from public.messages_claim(50, '2031-06-11 08:30'::timestamp at time zone 'Europe/Lisbon')
            where channel = 'sms'), 'Ana', 'de manhã o SMS sai, com o primeiro nome');
select lives_ok($$ select public.messages_mark(o.id, 'failed', '+351912000001', null, 'x', 'test', null, 'erro')
                     from public.message_outbox o
                    where o.appointment_id = (select v from pg_temp.ids where k = 'ana') and o.channel = 'sms' $$,
  'falha registada');
select is((select status::text from public.message_outbox
            where appointment_id = (select v from pg_temp.ids where k = 'ana') and channel = 'sms'), 'queued',
  'depois de uma falha volta a tentar');
-- Se a marcação for cancelada entretanto, já não sai.
update public.appointments set status = 'cancelled_late', cancelled_at = now()
 where id = (select v from pg_temp.ids where k = 'ana');
select is_empty($$ select * from public.messages_claim(50, '2031-06-11 08:50'::timestamp at time zone 'Europe/Lisbon') $$,
  'cancelada: nada para enviar');
select is((select status::text from public.message_outbox
            where appointment_id = (select v from pg_temp.ids where k = 'ana') and channel = 'sms'), 'skipped',
  'fica como não enviada');

-- O administrador vê o registo (com contactos) e pode mandar uma mensagem de teste.
select pg_temp.act_as('a1600000-0000-0000-0000-000000000001');
set local role authenticated;
select is((select count(*)::int from public.message_log(50, 'c1600000-0000-0000-0000-000000000001')), 2,
  'registo do cliente');
select throws_ok($$ select public.messages_send_test('sms', '912') $$, '23514', null, 'número inválido');
select lives_ok($$ select public.messages_send_test('email', 'teste@msg.pt') $$, 'mensagem de teste');
reset role;

-- Vaga na lista de espera → aviso por SMS e email.
insert into public.resources (id, name, type, capacity) values
  ('4e160000-0000-0000-0000-000000000001', 'Estúdio Msg', 'studio', 4);
insert into public.services (id, discipline_id, name, duration_min) values
  ('5e160000-0000-0000-0000-000000000002', 'pilates', 'Pilates Msg', 50);
insert into public.staff_services (staff_id, service_id) values
  ('51600000-0000-0000-0000-000000000003', '5e160000-0000-0000-0000-000000000002');
insert into public.class_sessions (id, service_id, staff_id, resource_id, starts_at, ends_at, capacity) values
  ('ce160000-0000-0000-0000-000000000001', '5e160000-0000-0000-0000-000000000002',
   '51600000-0000-0000-0000-000000000003', '4e160000-0000-0000-0000-000000000001',
   '2031-06-12 18:00'::timestamp at time zone 'Europe/Lisbon',
   '2031-06-12 18:50'::timestamp at time zone 'Europe/Lisbon', 4);
insert into public.waitlist_entries (id, client_id, session_id) values
  ('ae160000-0000-0000-0000-000000000001', 'c1600000-0000-0000-0000-000000000001', 'ce160000-0000-0000-0000-000000000001');
update public.waitlist_entries set status = 'offered', offered_at = now(), offer_expires_at = now() + interval '2 hours'
 where id = 'ae160000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.message_outbox
            where waitlist_entry_id = 'ae160000-0000-0000-0000-000000000001'), 2, 'vaga: SMS e email');

select * from finish();
rollback;

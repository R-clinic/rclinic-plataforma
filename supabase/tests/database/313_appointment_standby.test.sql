-- Marcações em stand-by: guardam a hora (conflitos como as outras), só da equipa e «Por
-- confirmar», saem ao mudar de estado, sem lembretes, sem avisos, fora da área de cliente e
-- sem pagamento antes da consulta.
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

insert into auth.users (id, email) values
  ('a3120000-0000-0000-0000-000000000001', 'rec@standby.pt'),
  ('a3120000-0000-0000-0000-000000000002', 'ana@standby.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('53120000-0000-0000-0000-000000000001', 'a3120000-0000-0000-0000-000000000001', 'Rec Standby', 'RecS', 'rec@standby.pt', 'reception'),
  ('53120000-0000-0000-0000-000000000002', null, 'Fisio Standby', 'FisS', 'fis@standby.pt', 'clinician');
insert into public.services (id, discipline_id, name, duration_min, price_cents) values
  ('5e312000-0000-0000-0000-000000000001', 'physio', 'Fisio Standby', 60, 3000);
insert into public.staff_services (staff_id, service_id) values
  ('53120000-0000-0000-0000-000000000002', '5e312000-0000-0000-0000-000000000001');
insert into public.clients (id, full_name, email, phone_e164, user_id) values
  ('c3120000-0000-0000-0000-000000000001', 'Ana Standby', 'ana@standby.pt', '+351912000312',
   'a3120000-0000-0000-0000-000000000002');

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

-- 1. A receção cria uma marcação em stand-by -----------------------------------------------------
select pg_temp.act_as('a3120000-0000-0000-0000-000000000001');
set local role authenticated;
select lives_ok($$
  insert into public.appointments (id, client_id, service_id, staff_id, starts_at, ends_at, price_cents,
                                   status, source, standby_at, allow_outside_hours)
  values ('ab312000-0000-0000-0000-000000000001', 'c3120000-0000-0000-0000-000000000001',
          '5e312000-0000-0000-0000-000000000001', '53120000-0000-0000-0000-000000000002',
          ((now() at time zone 'Europe/Lisbon')::date + 2 + time '10:00') at time zone 'Europe/Lisbon',
          ((now() at time zone 'Europe/Lisbon')::date + 2 + time '11:00') at time zone 'Europe/Lisbon',
          3000, 'pending', 'staff', now() - interval '5 days', true) $$,
  'a receção cria uma marcação em stand-by');
select ok((select standby_at > now() - interval '1 minute' from public.appointments
            where id = 'ab312000-0000-0000-0000-000000000001'), 'o stand-by começa agora (a hora enviada não conta)');
select throws_ok($$
  insert into public.appointments (client_id, service_id, staff_id, starts_at, ends_at, price_cents,
                                   status, source, allow_outside_hours)
  values ('c3120000-0000-0000-0000-000000000001', '5e312000-0000-0000-0000-000000000001',
          '53120000-0000-0000-0000-000000000002',
          ((now() at time zone 'Europe/Lisbon')::date + 2 + time '10:30') at time zone 'Europe/Lisbon',
          ((now() at time zone 'Europe/Lisbon')::date + 2 + time '11:30') at time zone 'Europe/Lisbon', 3000, 'confirmed', 'staff', true) $$,
  '23P01', null, 'a hora fica guardada: outra marcação por cima dá conflito');
select throws_ok($$
  insert into public.appointments (client_id, service_id, staff_id, starts_at, ends_at, price_cents,
                                   status, source, standby_at, allow_outside_hours)
  values ('c3120000-0000-0000-0000-000000000001', '5e312000-0000-0000-0000-000000000001',
          '53120000-0000-0000-0000-000000000002',
          date_trunc('day', now()) + interval '3 days 10 hours', date_trunc('day', now()) + interval '3 days 11 hours',
          3000, 'confirmed', 'staff', now(), true) $$,
  '23514', null, 'stand-by só com «Por confirmar»');

-- 2. Nada é enviado ------------------------------------------------------------------------------
select is(public.messages_notify_booking(array['ab312000-0000-0000-0000-000000000001'::uuid], 'created'), 0,
  '«Avisar o cliente» não manda nada em stand-by');
reset role;
update public.message_settings set reminders_enabled = true, reminder_email = true, reminder_days_before = 2;
-- Para comparar: uma marcação normal no mesmo dia recebe o lembrete.
insert into public.appointments (id, client_id, service_id, staff_id, starts_at, ends_at, price_cents,
                                 status, source, allow_outside_hours)
values ('ab312000-0000-0000-0000-000000000002', 'c3120000-0000-0000-0000-000000000001',
        '5e312000-0000-0000-0000-000000000001', '53120000-0000-0000-0000-000000000002',
        ((now() at time zone 'Europe/Lisbon')::date + 2 + time '15:00') at time zone 'Europe/Lisbon',
        ((now() at time zone 'Europe/Lisbon')::date + 2 + time '16:00') at time zone 'Europe/Lisbon',
        3000, 'confirmed', 'staff', true);
select private.enqueue_reminders(((now() at time zone 'Europe/Lisbon')::date + time '23:00') at time zone 'Europe/Lisbon');
select ok((select count(*)::int from public.message_outbox
            where appointment_id = 'ab312000-0000-0000-0000-000000000002' and kind = 'reminder') > 0,
  'a marcação normal recebe o lembrete');
select is((select count(*)::int from public.message_outbox
            where appointment_id = 'ab312000-0000-0000-0000-000000000001'), 0,
  'sem lembretes nem avisos enquanto está em stand-by');
select is(private.appointment_open_due('ab312000-0000-0000-0000-000000000001'), 0,
  'não se paga antes da consulta em stand-by');

-- 3. Área de cliente: não aparece ----------------------------------------------------------------
select pg_temp.act_as('a3120000-0000-0000-0000-000000000002');
set local role authenticated;
select is((select count(*)::int from public.portal_my_appointments()
            where id = 'ab312000-0000-0000-0000-000000000001'), 0, 'o cliente não vê a marcação em stand-by');
reset role;

-- 4. Mudar a hora mantém o stand-by; confirmar tira-o ------------------------------------------
select pg_temp.act_as('a3120000-0000-0000-0000-000000000001');
set local role authenticated;
update public.appointments set standby_at = now() + interval '1 day', internal_note = 'liga amanhã'
 where id = 'ab312000-0000-0000-0000-000000000001';
select ok((select standby_at < now() + interval '1 minute' from public.appointments
            where id = 'ab312000-0000-0000-0000-000000000001'), 'a hora de início do stand-by não muda');
update public.appointments set status = 'confirmed' where id = 'ab312000-0000-0000-0000-000000000001';
select is((select standby_at from public.appointments where id = 'ab312000-0000-0000-0000-000000000001'), null,
  'confirmar tira o stand-by');
select is(public.messages_notify_booking(array['ab312000-0000-0000-0000-000000000001'::uuid], 'created'), 1,
  'depois de confirmar, «Avisar o cliente» já manda o email');
reset role;
select is(private.appointment_open_due('ab312000-0000-0000-0000-000000000001'), 3000,
  'depois de confirmar, já se pode pagar antes');
select pg_temp.act_as('a3120000-0000-0000-0000-000000000002');
set local role authenticated;
select is((select count(*)::int from public.portal_my_appointments()
            where id = 'ab312000-0000-0000-0000-000000000001'), 1, 'e o cliente já a vê');
reset role;

-- 5. Do portal nunca ------------------------------------------------------------------------------
select throws_ok($$
  update public.appointments set status = 'pending', standby_at = now(), source = 'portal'
   where id = 'ab312000-0000-0000-0000-000000000002' $$,
  '23514', null, 'só marcações da equipa ficam em stand-by');

select * from finish();
rollback;

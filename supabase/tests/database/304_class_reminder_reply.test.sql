-- Confirmar ou desmarcar a aula de Pilates pelo link do lembrete: código nos lembretes das aulas,
-- confirmar não muda o estado, desmarcar segue as regras do Pilates (reposição a tempo, perde tarde),
-- o lugar fica livre e a lista de espera avança, o instrutor é avisado, o link caduca.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into auth.users (id, email) values
  ('a3040000-0000-0000-0000-000000000001', 'inst@aulalink.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('53040000-0000-0000-0000-000000000001', 'a3040000-0000-0000-0000-000000000001', 'Inst AulaLink', 'InstA',
   'inst@aulalink.pt', 'pilates_instructor');
insert into public.services (id, discipline_id, name, duration_min, price_cents) values
  ('5e304000-0000-0000-0000-000000000001', 'pilates', 'Pilates AulaLink', 50, 0);
insert into public.staff_services (staff_id, service_id) values
  ('53040000-0000-0000-0000-000000000001', '5e304000-0000-0000-0000-000000000001');
insert into public.resources (id, name, type, capacity) values
  ('4e304000-0000-0000-0000-000000000001', 'Estúdio AulaLink', 'studio', 1);
insert into public.clients (id, full_name, email, phone_e164) values
  ('c3040000-0000-0000-0000-000000000001', 'Ana AulaLink', 'ana@aulalink.pt', '+351912000304'),
  ('c3040000-0000-0000-0000-000000000002', 'Rui AulaLink', 'rui@aulalink.pt', '+351912000305');
update public.pilates_settings set cancel_notice_hours = 24;
-- 1: daqui a 3 dias (a tempo). 2: daqui a 5 h (tarde). 3: daqui a 4 dias (confirmar).
insert into public.class_sessions (id, service_id, staff_id, resource_id, starts_at, ends_at, capacity) values
  ('5c304000-0000-0000-0000-000000000001', '5e304000-0000-0000-0000-000000000001', '53040000-0000-0000-0000-000000000001',
   '4e304000-0000-0000-0000-000000000001', date_trunc('hour', now()) + interval '3 days',
   date_trunc('hour', now()) + interval '3 days 50 minutes', 1),
  ('5c304000-0000-0000-0000-000000000002', '5e304000-0000-0000-0000-000000000001', '53040000-0000-0000-0000-000000000001',
   '4e304000-0000-0000-0000-000000000001', date_trunc('hour', now()) + interval '5 hours',
   date_trunc('hour', now()) + interval '5 hours 50 minutes', 1),
  ('5c304000-0000-0000-0000-000000000003', '5e304000-0000-0000-0000-000000000001', '53040000-0000-0000-0000-000000000001',
   '4e304000-0000-0000-0000-000000000001', date_trunc('hour', now()) + interval '4 days',
   date_trunc('hour', now()) + interval '4 days 50 minutes', 1);
insert into public.class_enrollments (id, session_id, client_id, kind, source) values
  ('e3040000-0000-0000-0000-000000000001', '5c304000-0000-0000-0000-000000000001', 'c3040000-0000-0000-0000-000000000001', 'single', 'staff'),
  ('e3040000-0000-0000-0000-000000000002', '5c304000-0000-0000-0000-000000000002', 'c3040000-0000-0000-0000-000000000001', 'single', 'staff'),
  ('e3040000-0000-0000-0000-000000000003', '5c304000-0000-0000-0000-000000000003', 'c3040000-0000-0000-0000-000000000001', 'single', 'staff');
-- Rui espera por um lugar na aula 1 (com reposição para a usar).
insert into public.credit_ledger (client_id, entry, expires_at, note) values
  ('c3040000-0000-0000-0000-000000000002', 'grant', now() + interval '2 months', 'Teste');
insert into public.waitlist_entries (client_id, session_id, created_by) values
  ('c3040000-0000-0000-0000-000000000002', '5c304000-0000-0000-0000-000000000001', null);
insert into public.message_outbox (id, client_id, channel, kind, enrollment_id) values
  ('0b304000-0000-0000-0000-000000000001', 'c3040000-0000-0000-0000-000000000001', 'sms', 'class_reminder', 'e3040000-0000-0000-0000-000000000001'),
  ('0b304000-0000-0000-0000-000000000002', 'c3040000-0000-0000-0000-000000000001', 'email', 'class_reminder', 'e3040000-0000-0000-0000-000000000002'),
  ('0b304000-0000-0000-0000-000000000003', 'c3040000-0000-0000-0000-000000000001', 'email', 'class_reminder', 'e3040000-0000-0000-0000-000000000003'),
  ('0b304000-0000-0000-0000-000000000004', 'c3040000-0000-0000-0000-000000000001', 'push', 'class_reminder', 'e3040000-0000-0000-0000-000000000003');
create table pg_temp.k (n int primary key, code text);
insert into pg_temp.k select row_number() over (order by id), reply_code from public.message_outbox
 where id in ('0b304000-0000-0000-0000-000000000001', '0b304000-0000-0000-0000-000000000002',
              '0b304000-0000-0000-0000-000000000003');
grant select on pg_temp.k to anon;

-- 1. Código -----------------------------------------------------------------------------------
select is((select count(distinct code)::int from pg_temp.k where code ~ '^[0-9a-f]{16}$'), 3,
  'cada lembrete de aula (SMS/email) recebe o seu código');
select is((select reply_code from public.message_outbox where id = '0b304000-0000-0000-0000-000000000004'), null,
  'notificações na app não têm código');

-- 2. A página do link (anónimo) --------------------------------------------------------------
set local role anon;
select results_eq(
  $$ select state, what, late, makeup, cutoff_hours::int
       from public.reminder_reply_info((select code from pg_temp.k where n = 1)) $$,
  $$ values ('open', 'class', false, true, 24) $$,
  'aula a 3 dias: por responder, a tempo, desmarcar dá reposição');
select results_eq(
  $$ select late, makeup from public.reminder_reply_info((select code from pg_temp.k where n = 2)) $$,
  $$ values (true, false) $$,
  'aula a 5 h: tarde, sem reposição');
select throws_ok($$ select * from public.class_enrollments $$, '42501', null, 'anónimo não lê inscrições');

-- 3. Confirmar: grava a hora, o estado continua «inscrito» --------------------------------------
select is(public.reminder_reply((select code from pg_temp.k where n = 3), 'confirm'), 'confirmed', 'confirmar');
select is((select state from public.reminder_reply_info((select code from pg_temp.k where n = 3))), 'confirmed',
  'a página mostra que já confirmou');
reset role;
select ok((select client_confirmed_at is not null and status = 'booked' from public.class_enrollments
            where id = 'e3040000-0000-0000-0000-000000000003'), 'confirmação gravada, estado igual');
update public.class_enrollments set client_confirmed_at = null where id = 'e3040000-0000-0000-0000-000000000003';
select ok((select client_confirmed_at is not null from public.class_enrollments
            where id = 'e3040000-0000-0000-0000-000000000003'), 'a confirmação só muda pelo link');

-- 4. Desmarcar a tempo e tarde --------------------------------------------------------------
set local role anon;
select is(public.reminder_reply((select code from pg_temp.k where n = 1), 'cancel'), 'cancelled', 'desmarcar a tempo');
select is(public.reminder_reply((select code from pg_temp.k where n = 2), 'cancel'), 'cancelled', 'desmarcar tarde');
reset role;
select results_eq(
  $$ select status::text from public.class_enrollments
      where id in ('e3040000-0000-0000-0000-000000000001', 'e3040000-0000-0000-0000-000000000002') order by id $$,
  $$ values ('cancelled_on_time'), ('cancelled_late') $$,
  'a tempo = desmarcou a tempo; a menos de 24 h = desmarcou tarde');
select is((select count(*)::int from public.credit_ledger
            where client_id = 'c3040000-0000-0000-0000-000000000001' and entry = 'grant'), 1,
  'só a desmarcação a tempo dá reposição');
select is((select status::text from public.waitlist_entries
            where client_id = 'c3040000-0000-0000-0000-000000000002'), 'offered',
  'o lugar fica livre e a lista de espera avança');
select is((select count(*)::int from public.message_outbox
            where kind = 'staff_booking' and staff_id = '53040000-0000-0000-0000-000000000001'
              and details ->> 'what' = 'declined'), 0,
  'sem notificações ligadas o instrutor não recebe nada (sem aparelho)');

-- 5. Depois de desmarcar, ou depois da hora, o link já não faz nada ----------------------------
set local role anon;
select is(public.reminder_reply((select code from pg_temp.k where n = 1), 'confirm'), 'cancelled',
  'já desmarcada: não volta a confirmar');
reset role;
update public.class_sessions set starts_at = now() - interval '2 hours', ends_at = now() - interval '1 hour'
 where id = '5c304000-0000-0000-0000-000000000003';
set local role anon;
select is(public.reminder_reply((select code from pg_temp.k where n = 3), 'cancel'), 'past',
  'depois da hora o link caduca');
reset role;
select is((select status::text from public.class_enrollments where id = 'e3040000-0000-0000-0000-000000000003'),
  'booked', 'o link caducado não mexe na inscrição');

select * from finish();
rollback;

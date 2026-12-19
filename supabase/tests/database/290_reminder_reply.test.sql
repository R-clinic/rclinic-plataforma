-- Confirmar ou desmarcar pelo link do lembrete: código só nos lembretes de consulta, página
-- sem dados de saúde, confirmar não muda o estado, desmarcar a tempo / tarde, link caduca.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

insert into auth.users (id, email) values
  ('a2900000-0000-0000-0000-000000000001', 'pro@lembrete.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('52900000-0000-0000-0000-000000000001', 'a2900000-0000-0000-0000-000000000001', 'Pro Lembrete', 'ProL', 'pro@lembrete.pt', 'clinician');
insert into public.services (id, discipline_id, name, duration_min, price_cents) values
  ('5e290000-0000-0000-0000-000000000001', 'physio', 'Fisio Lembrete', 60, 3000);
insert into public.staff_services (staff_id, service_id) values
  ('52900000-0000-0000-0000-000000000001', '5e290000-0000-0000-0000-000000000001');
insert into public.clients (id, full_name, email, phone_e164) values
  ('c2900000-0000-0000-0000-000000000001', 'Ana Lembrete', 'ana@lembrete.pt', '+351912000290');
update public.portal_settings set cancel_cutoff_hours = 12;
-- A: daqui a 3 dias (a tempo). B: daqui a 2 h (tarde). C: daqui a 4 dias (confirmar).
insert into public.appointments (id, client_id, service_id, staff_id, starts_at, ends_at, price_cents,
                                 status, allow_outside_hours, allow_overlap) values
  ('ab290000-0000-0000-0000-000000000001', 'c2900000-0000-0000-0000-000000000001', '5e290000-0000-0000-0000-000000000001',
   '52900000-0000-0000-0000-000000000001', date_trunc('hour', now()) + interval '3 days',
   date_trunc('hour', now()) + interval '3 days 1 hour', 3000, 'confirmed', true, true),
  ('ab290000-0000-0000-0000-000000000002', 'c2900000-0000-0000-0000-000000000001', '5e290000-0000-0000-0000-000000000001',
   '52900000-0000-0000-0000-000000000001', now() + interval '2 hours',
   now() + interval '3 hours', 3000, 'confirmed', true, true),
  ('ab290000-0000-0000-0000-000000000003', 'c2900000-0000-0000-0000-000000000001', '5e290000-0000-0000-0000-000000000001',
   '52900000-0000-0000-0000-000000000001', date_trunc('hour', now()) + interval '4 days',
   date_trunc('hour', now()) + interval '4 days 1 hour', 3000, 'pending', true, true);
insert into public.message_outbox (id, client_id, channel, kind, appointment_id) values
  ('0b290000-0000-0000-0000-000000000001', 'c2900000-0000-0000-0000-000000000001', 'sms', 'reminder', 'ab290000-0000-0000-0000-000000000001'),
  ('0b290000-0000-0000-0000-000000000002', 'c2900000-0000-0000-0000-000000000001', 'email', 'reminder', 'ab290000-0000-0000-0000-000000000002'),
  ('0b290000-0000-0000-0000-000000000003', 'c2900000-0000-0000-0000-000000000001', 'email', 'reminder', 'ab290000-0000-0000-0000-000000000003'),
  ('0b290000-0000-0000-0000-000000000004', 'c2900000-0000-0000-0000-000000000001', 'email', 'booking_created', null);
create table pg_temp.k (n int primary key, code text);
insert into pg_temp.k select row_number() over (order by id), reply_code from public.message_outbox
 where id in ('0b290000-0000-0000-0000-000000000001', '0b290000-0000-0000-0000-000000000002',
              '0b290000-0000-0000-0000-000000000003');
grant select on pg_temp.k to anon;

-- 1. Código -----------------------------------------------------------------------------------
select is((select count(*)::int from pg_temp.k where code ~ '^[0-9a-f]{16}$'), 3,
  'cada lembrete de consulta recebe um código de 16 algarismos');
select is((select reply_code from public.message_outbox where id = '0b290000-0000-0000-0000-000000000004'), null,
  'outras mensagens não têm código');
select is((select count(distinct code)::int from pg_temp.k), 3, 'códigos diferentes');

-- 2. A página do link (anónimo) --------------------------------------------------------------
set local role anon;
select is((select state from public.reminder_reply_info((select code from pg_temp.k where n = 1))), 'open',
  'página: marcação por responder');
select is((select late from public.reminder_reply_info((select code from pg_temp.k where n = 1))), false,
  'a 3 dias não é tarde');
select is((select late from public.reminder_reply_info((select code from pg_temp.k where n = 2))), true,
  'a 2 horas é tarde (menos de 12 h)');
select is((select count(*)::int from public.reminder_reply_info('0123456789abcdef')), 0, 'código inventado: nada');
select is(public.reminder_reply('nao-e-codigo', 'cancel'), 'invalid', 'código com outro formato: inválido');
select is(public.reminder_reply((select code from pg_temp.k where n = 1), 'apagar'), 'invalid', 'ação desconhecida: inválido');
select throws_ok($$ select * from public.appointments $$, '42501', null, 'anónimo não lê marcações');

-- 3. Confirmar: grava a hora, não muda o estado («Pendente» continua para a receção) ------------
select is(public.reminder_reply((select code from pg_temp.k where n = 3), 'confirm'), 'confirmed', 'confirmar');
reset role;
select ok((select client_confirmed_at is not null and status = 'pending' from public.appointments
            where id = 'ab290000-0000-0000-0000-000000000003'), 'confirmação gravada, estado igual');
-- A equipa não consegue escrever a confirmação à mão; mudar a hora apaga-a.
update public.appointments set client_confirmed_at = null where id = 'ab290000-0000-0000-0000-000000000003';
select ok((select client_confirmed_at is not null from public.appointments
            where id = 'ab290000-0000-0000-0000-000000000003'), 'a confirmação só muda pelo link');
update public.appointments set starts_at = starts_at + interval '1 hour', ends_at = ends_at + interval '1 hour'
 where id = 'ab290000-0000-0000-0000-000000000003';
select is((select client_confirmed_at from public.appointments where id = 'ab290000-0000-0000-0000-000000000003'),
  null, 'mudar a hora apaga a confirmação');

-- 4. Desmarcar a tempo e tarde --------------------------------------------------------------
set local role anon;
select is(public.reminder_reply((select code from pg_temp.k where n = 1), 'cancel'), 'cancelled', 'desmarcar a tempo');
select is(public.reminder_reply((select code from pg_temp.k where n = 2), 'cancel'), 'cancelled', 'desmarcar tarde');
reset role;
select results_eq(
  $$ select status::text from public.appointments
      where id in ('ab290000-0000-0000-0000-000000000001', 'ab290000-0000-0000-0000-000000000002') order by id $$,
  $$ values ('cancelled_on_time'), ('cancelled_late') $$,
  'a tempo = cancelada a tempo; a menos de 12 h = cancelada tarde');
select is((select count(*)::int from public.message_outbox
            where kind = 'booking_cancelled' and client_id = 'c2900000-0000-0000-0000-000000000001'), 2,
  'o cliente recebe o aviso de desmarcação por email (com autorização dos lembretes)');

-- 5. Depois de desmarcar, ou depois da hora, o link já não faz nada ----------------------------
set local role anon;
select is(public.reminder_reply((select code from pg_temp.k where n = 1), 'confirm'), 'cancelled',
  'já desmarcada: não volta a confirmar');
reset role;
update public.appointments set starts_at = now() - interval '2 hours', ends_at = now() - interval '1 hour'
 where id = 'ab290000-0000-0000-0000-000000000003';
set local role anon;
select is(public.reminder_reply((select code from pg_temp.k where n = 3), 'cancel'), 'past',
  'depois da hora o link caduca');

select * from finish();
rollback;

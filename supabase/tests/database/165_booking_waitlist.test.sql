-- Lista de espera das consultas e estado dos lembretes na agenda.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id, email) values
  ('a1650000-0000-0000-0000-000000000001', 'adm@le.pt'),
  ('a1650000-0000-0000-0000-000000000002', 'rec@le.pt'),
  ('a1650000-0000-0000-0000-000000000003', 'ro@le.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('51650000-0000-0000-0000-000000000001', 'a1650000-0000-0000-0000-000000000001', 'Adm LE', 'AdmLE', 'adm@le.pt', 'admin'),
  ('51650000-0000-0000-0000-000000000002', 'a1650000-0000-0000-0000-000000000002', 'Rec LE', 'RecLE', 'rec@le.pt', 'reception'),
  ('51650000-0000-0000-0000-000000000003', 'a1650000-0000-0000-0000-000000000003', 'Ro LE', 'RoLE', 'ro@le.pt', 'clinician_readonly'),
  ('51650000-0000-0000-0000-000000000004', null, 'Pro LE', 'ProLE', 'pro@le.pt', 'clinician');
insert into public.services (id, discipline_id, name, duration_min, price_cents) values
  ('5e165000-0000-0000-0000-000000000001', 'physio', 'Fisio LE', 60, 4000);
insert into public.staff_services (staff_id, service_id) values
  ('51650000-0000-0000-0000-000000000004', '5e165000-0000-0000-0000-000000000001')
  on conflict do nothing;
insert into public.clients (id, full_name) values
  ('c1650000-0000-0000-0000-000000000001', 'Ana Espera'),
  ('c1650000-0000-0000-0000-000000000002', 'Beto Outro');
insert into public.appointments (id, client_id, service_id, staff_id, starts_at, ends_at, price_cents,
                                 allow_outside_hours, allow_overlap) values
  ('a9165000-0000-0000-0000-000000000001', 'c1650000-0000-0000-0000-000000000001',
   '5e165000-0000-0000-0000-000000000001', '51650000-0000-0000-0000-000000000004',
   '2031-06-11 10:00'::timestamp at time zone 'Europe/Lisbon',
   '2031-06-11 11:00'::timestamp at time zone 'Europe/Lisbon', 4000, true, true),
  ('a9165000-0000-0000-0000-000000000002', 'c1650000-0000-0000-0000-000000000002',
   '5e165000-0000-0000-0000-000000000001', '51650000-0000-0000-0000-000000000004',
   '2031-06-11 12:00'::timestamp at time zone 'Europe/Lisbon',
   '2031-06-11 13:00'::timestamp at time zone 'Europe/Lisbon', 4000, true, true);
insert into public.message_outbox (client_id, channel, kind, appointment_id, status, sent_at) values
  ('c1650000-0000-0000-0000-000000000001', 'sms', 'reminder', 'a9165000-0000-0000-0000-000000000001', 'sent', now());

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

select is((select very_urgent_days || '/' || urgent_days || '/' || normal_days || '/' || coalesce(low_days::text, '-')
             from public.booking_waitlist_settings), '2/7/21/-', 'prazos por omissão: 2, 7, 21 dias e sem prazo');

-- A receção junta à lista: a especialidade vem do serviço.
select pg_temp.act_as('a1650000-0000-0000-0000-000000000002');
set local role authenticated;
insert into public.booking_waitlist (id, client_id, service_id, urgency, staff_ids) values
  ('e1650000-0000-0000-0000-000000000001', 'c1650000-0000-0000-0000-000000000001',
   '5e165000-0000-0000-0000-000000000001', 'very_urgent', array['51650000-0000-0000-0000-000000000004']::uuid[]);
select is((select discipline_id from public.booking_waitlist where id = 'e1650000-0000-0000-0000-000000000001'),
  'physio', 'a especialidade vem do serviço');
select is((select created_by from public.booking_waitlist where id = 'e1650000-0000-0000-0000-000000000001'),
  '51650000-0000-0000-0000-000000000002'::uuid, 'fica registado quem juntou');

select throws_ok($$ insert into public.booking_waitlist (client_id, discipline_id, service_id)
                     values ('c1650000-0000-0000-0000-000000000001', 'psychology', '5e165000-0000-0000-0000-000000000001') $$,
  '23514', null, 'serviço de outra especialidade não entra');
select throws_ok($$ insert into public.booking_waitlist (client_id) values ('c1650000-0000-0000-0000-000000000001') $$,
  '23514', null, 'sem especialidade nem serviço não entra');

-- Marcar com a marcação de outro cliente: recusa. Com a dele: fecha.
select throws_ok($$ update public.booking_waitlist set status = 'booked', appointment_id = 'a9165000-0000-0000-0000-000000000002'
                     where id = 'e1650000-0000-0000-0000-000000000001' $$,
  '23514', null, 'não fecha com a marcação de outro cliente');
update public.booking_waitlist set status = 'booked', appointment_id = 'a9165000-0000-0000-0000-000000000001'
 where id = 'e1650000-0000-0000-0000-000000000001';
select ok((select closed_at is not null and closed_by = '51650000-0000-0000-0000-000000000002'
             from public.booking_waitlist where id = 'e1650000-0000-0000-0000-000000000001'),
  'marcada: guarda quem e quando');

-- Retirar exige motivo; reabrir limpa o fecho.
insert into public.booking_waitlist (id, client_id, discipline_id, urgency) values
  ('e1650000-0000-0000-0000-000000000002', 'c1650000-0000-0000-0000-000000000002', 'physio', 'low');
select throws_ok($$ update public.booking_waitlist set status = 'removed' where id = 'e1650000-0000-0000-0000-000000000002' $$,
  '23514', null, 'retirar sem motivo não dá');
update public.booking_waitlist set status = 'removed', close_reason = 'já não precisa'
 where id = 'e1650000-0000-0000-0000-000000000002';
update public.booking_waitlist set status = 'open' where id = 'e1650000-0000-0000-0000-000000000002';
select ok((select closed_at is null and close_reason is null from public.booking_waitlist
            where id = 'e1650000-0000-0000-0000-000000000002'), 'reabrir limpa o fecho');

-- Nada se apaga; a receção não muda os prazos.
select throws_ok($$ delete from public.booking_waitlist where id = 'e1650000-0000-0000-0000-000000000002' $$,
  '42501', null, 'não se apaga');
update public.booking_waitlist_settings set urgent_days = 30;
reset role;
select is((select urgent_days from public.booking_waitlist_settings), 7::smallint, 'a receção não muda os prazos');

-- Só consulta: não vê a lista.
select pg_temp.act_as('a1650000-0000-0000-0000-000000000003');
set local role authenticated;
select is_empty($$ select * from public.booking_waitlist $$, 'quem só consulta não vê a lista de espera');
reset role;

-- Estado do lembrete: a receção vê o canal e o estado (sem ler a fila).
select pg_temp.act_as('a1650000-0000-0000-0000-000000000002');
set local role authenticated;
select results_eq(
  $$ select channel::text, status::text from public.appointment_reminders(
       array['a9165000-0000-0000-0000-000000000001', 'a9165000-0000-0000-0000-000000000002']::uuid[]) $$,
  $$ values ('sms', 'sent') $$,
  'a receção vê o estado do lembrete');
reset role;

select * from finish();
rollback;

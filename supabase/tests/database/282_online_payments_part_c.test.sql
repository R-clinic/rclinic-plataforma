-- Pagamentos online (parte C): pagar ao marcar online. A hora fica guardada uns minutos,
-- só MB WAY, sem pagamento a tempo é desmarcada (com aviso) e a hora fica livre.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into auth.users (id, email) values
  ('a2820000-0000-0000-0000-000000000002', 'pro@onlinec.pt'),
  ('a2820000-0000-0000-0000-000000000003', 'cliente@onlinec.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('52820000-0000-0000-0000-000000000002', 'a2820000-0000-0000-0000-000000000002', 'Pro OnlineC', 'ProC', 'pro@onlinec.pt', 'clinician');
insert into public.services (id, discipline_id, name, duration_min, price_cents) values
  ('5e282000-0000-0000-0000-000000000001', 'physio', 'Fisio OnlineC', 60, 3500),
  ('5e282000-0000-0000-0000-000000000002', 'physio', 'Grátis OnlineC', 30, 0);
insert into public.staff_services (staff_id, service_id) values
  ('52820000-0000-0000-0000-000000000002', '5e282000-0000-0000-0000-000000000001'),
  ('52820000-0000-0000-0000-000000000002', '5e282000-0000-0000-0000-000000000002');
insert into public.clients (id, full_name, email, user_id) values
  ('c2820000-0000-0000-0000-000000000001', 'Carla OnlineC', 'cliente@onlinec.pt', 'a2820000-0000-0000-0000-000000000003');

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;
create table pg_temp.r (k text primary key, v jsonb);
grant all on pg_temp.r to authenticated, anon, service_role;

-- Marcação "do portal" (a validação da hora é a do portal_book; aqui só interessa o que vem depois).
create function pg_temp.book(p_id uuid, p_service uuid, p_days int, p_status text default 'confirmed')
returns void language sql as $$
  insert into public.appointments (id, client_id, service_id, staff_id, starts_at, ends_at, price_cents,
                                   status, source, allow_outside_hours)
  select p_id, 'c2820000-0000-0000-0000-000000000001', p_service, '52820000-0000-0000-0000-000000000002',
         ((current_date + p_days)::text || ' 10:00')::timestamp at time zone 'Europe/Lisbon',
         ((current_date + p_days)::text || ' 11:00')::timestamp at time zone 'Europe/Lisbon',
         s.price_cents, p_status::public.appointment_status, 'portal', true
    from public.services s where s.id = p_service;
$$;

-- 1. Desligado: marca como antes ------------------------------------------------------------
select pg_temp.book('ab282000-0000-0000-0000-000000000001', '5e282000-0000-0000-0000-000000000001', 3);
select is((select payment_hold_until from public.appointments where id = 'ab282000-0000-0000-0000-000000000001'),
  null, 'opção desligada: a marcação online não fica à espera de pagamento');

-- 2. Ligado ---------------------------------------------------------------------------------
update public.online_payment_settings set allow_booking = true;
select pg_temp.book('ab282000-0000-0000-0000-000000000002', '5e282000-0000-0000-0000-000000000001', 4);
select pg_temp.book('ab282000-0000-0000-0000-000000000003', '5e282000-0000-0000-0000-000000000002', 5);
select pg_temp.book('ab282000-0000-0000-0000-000000000004', '5e282000-0000-0000-0000-000000000001', 6, 'pending');
insert into public.appointments (id, client_id, service_id, staff_id, starts_at, ends_at, price_cents,
                                 status, source, allow_outside_hours)
values ('ab282000-0000-0000-0000-000000000005', 'c2820000-0000-0000-0000-000000000001',
        '5e282000-0000-0000-0000-000000000001', '52820000-0000-0000-0000-000000000002',
        ((current_date + 7)::text || ' 10:00')::timestamp at time zone 'Europe/Lisbon',
        ((current_date + 7)::text || ' 11:00')::timestamp at time zone 'Europe/Lisbon', 3500, 'confirmed', 'staff', true);
select ok((select payment_hold_until between now() + interval '14 minutes' and now() + interval '16 minutes'
             from public.appointments where id = 'ab282000-0000-0000-0000-000000000002'),
  'marcada online com preço: hora guardada 15 minutos');
select is((select payment_hold_until from public.appointments where id = 'ab282000-0000-0000-0000-000000000003'),
  null, 'serviço sem preço: nada a pagar');
select is((select payment_hold_until from public.appointments where id = 'ab282000-0000-0000-0000-000000000004'),
  null, 'precisa de confirmação da receção: não se paga ao marcar');
select is((select payment_hold_until from public.appointments where id = 'ab282000-0000-0000-0000-000000000005'),
  null, 'marcada pela receção: não fica à espera de pagamento');
update public.appointments set payment_hold_until = null where id = 'ab282000-0000-0000-0000-000000000002';
select isnt((select payment_hold_until from public.appointments where id = 'ab282000-0000-0000-0000-000000000002'),
  null, 'o prazo não se tira por fora');

-- 3. O cliente vê-a para pagar (mesmo com «pagar antes» desligado), só por MB WAY ----------------
select pg_temp.act_as('a2820000-0000-0000-0000-000000000003');
set local role authenticated;
insert into pg_temp.r values ('info', public.portal_booking_pay_info());
insert into pg_temp.r values ('bp', public.portal_booking_payment('ab282000-0000-0000-0000-000000000002'));
insert into pg_temp.r values ('p1', public.portal_payables());
select throws_ok($$ select public.portal_payment_start(array['a:ab282000-0000-0000-0000-000000000002'], 'mb_reference', 'teste') $$,
  '23514', 'Para guardar a hora, pague por MB WAY (a referência Multibanco demora demasiado).',
  'para guardar a hora só se paga por MB WAY');
reset role;
select is((select v from pg_temp.r where k = 'info'), '{"required": true, "hold_minutes": 15}'::jsonb,
  'o assistente sabe que tem de pagar e em quantos minutos');
select is((select (v ->> 'amount_cents')::int from pg_temp.r where k = 'bp'), 3500, 'valor a pagar depois de marcar');
select is((select jsonb_agg(l ->> 'key') from pg_temp.r, jsonb_array_elements(v -> 'lines') l where k = 'p1'),
  '["a:ab282000-0000-0000-0000-000000000002"]'::jsonb,
  'em «Por pagar» só aparece a marcação à espera (as outras opções estão desligadas)');
select ok((select (l ->> 'overdue')::boolean and l ->> 'hold_until' is not null
             from pg_temp.r, jsonb_array_elements(v -> 'lines') l where k = 'p1'),
  'vem já escolhida e com o prazo');

-- 4. MB WAY em curso segura a hora; sem pagamento, é desmarcada --------------------------------
select pg_temp.act_as('a2820000-0000-0000-0000-000000000003');
set local role authenticated;
insert into pg_temp.r values ('s1', public.portal_payment_start(array['a:ab282000-0000-0000-0000-000000000002'], 'mbway', 'teste'));
reset role;
select set_config('request.jwt.claims', '', true);
alter table public.appointments disable trigger appointments_payment_hold_keep;
update public.appointments set payment_hold_until = now() - interval '1 minute'
 where id = 'ab282000-0000-0000-0000-000000000002';
alter table public.appointments enable trigger appointments_payment_hold_keep;
select is(private.booking_holds_expire(), 0, 'com um MB WAY em curso a hora continua guardada');
update public.online_payments set status = 'failed'
 where id = (select (v ->> 'id')::uuid from pg_temp.r where k = 's1');
select is(private.booking_holds_expire(), 1, 'sem pagamento a tempo, é desmarcada');
select is((select status::text || '|' || cancel_reason from public.appointments where id = 'ab282000-0000-0000-0000-000000000002'),
  'cancelled_on_time|Marcação online não paga a tempo', 'fica desmarcada com o motivo');
select is((select count(*)::int from public.message_outbox
            where appointment_id = 'ab282000-0000-0000-0000-000000000002' and kind = 'booking_cancelled'),
  (select count(*)::int from public.message_outbox
    where appointment_id = 'ab282000-0000-0000-0000-000000000002' and kind = 'booking_created'),
  'o cliente é avisado de que foi desmarcada (pelos mesmos meios do aviso da marcação)');

-- 5. Paga a tempo: não é desmarcada --------------------------------------------------------
select pg_temp.book('ab282000-0000-0000-0000-000000000006', '5e282000-0000-0000-0000-000000000001', 8);
select pg_temp.act_as('a2820000-0000-0000-0000-000000000003');
set local role authenticated;
insert into pg_temp.r values ('s2', public.portal_payment_start(array['a:ab282000-0000-0000-0000-000000000006'], 'mbway', 'teste'));
reset role;
set local role service_role;
select public.online_payment_confirm((select (v ->> 'id')::uuid from pg_temp.r where k = 's2'), 'REF-C');
reset role;
alter table public.appointments disable trigger appointments_payment_hold_keep;
update public.appointments set payment_hold_until = now() - interval '1 minute'
 where id = 'ab282000-0000-0000-0000-000000000006';
alter table public.appointments enable trigger appointments_payment_hold_keep;
select is(private.booking_holds_expire(), 0, 'paga a tempo: não é desmarcada');
select is((select status::text from public.appointments where id = 'ab282000-0000-0000-0000-000000000006'),
  'confirmed', 'continua confirmada');
select ok(exists (select 1 from cron.job where jobname = 'reservas-por-pagar' and schedule = '* * * * *'),
  'tarefa automática de minuto a minuto');

select * from finish();
rollback;

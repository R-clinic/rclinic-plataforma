-- Fase 4 (parte 2): avisos de marcação (feita/mudada/cancelada), notificações na app
-- (clientes e equipa) e campanhas só com autorização e "deixar de receber".
begin;
create extension if not exists pgtap with schema extensions;
select plan(34);

insert into auth.users (id, email) values
  ('a1620000-0000-0000-0000-000000000001', 'adm@m2.pt'),
  ('a1620000-0000-0000-0000-000000000002', 'pro@m2.pt'),
  ('a1620000-0000-0000-0000-000000000003', 'out@m2.pt'),
  ('a1620000-0000-0000-0000-000000000004', 'ana@m2.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('51620000-0000-0000-0000-000000000001', 'a1620000-0000-0000-0000-000000000001', 'Adm M2', 'AdmM2', 'adm@m2.pt', 'admin'),
  ('51620000-0000-0000-0000-000000000002', 'a1620000-0000-0000-0000-000000000002', 'Pro M2', 'ProM2', 'pro@m2.pt', 'clinician'),
  ('51620000-0000-0000-0000-000000000003', 'a1620000-0000-0000-0000-000000000003', 'Out M2', 'OutM2', 'out@m2.pt', 'clinician');
insert into public.services (id, discipline_id, name, duration_min, price_cents) values
  ('5e162000-0000-0000-0000-000000000001', 'physio', 'Fisio M2', 45, 4000);
insert into public.staff_services (staff_id, service_id) values
  ('51620000-0000-0000-0000-000000000002', '5e162000-0000-0000-0000-000000000001'),
  ('51620000-0000-0000-0000-000000000003', '5e162000-0000-0000-0000-000000000001');
insert into public.working_hours (staff_id, weekday, start_time, end_time)
  select '51620000-0000-0000-0000-000000000002', d, '08:00', '20:00' from generate_series(1, 7) d;
insert into public.clients (id, full_name, phone_e164, email, user_id) values
  ('c1620000-0000-0000-0000-000000000001', 'Ana Avisos', '+351912200001', 'ana@m2.pt', 'a1620000-0000-0000-0000-000000000004'),
  ('c1620000-0000-0000-0000-000000000002', 'Bruno SemEmail', '+351912200002', null, null),
  ('c1620000-0000-0000-0000-000000000003', 'Carla Promo', '+351912200003', 'carla@m2.pt', null);

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;
create function pg_temp.book(p_client uuid, p_staff uuid, p_day text, p_status text default 'confirmed',
                             p_source text default 'staff')
returns uuid language sql as $$
  insert into public.appointments (client_id, service_id, staff_id, starts_at, ends_at, price_cents,
                                   status, source, allow_outside_hours, allow_overlap)
  values (p_client, '5e162000-0000-0000-0000-000000000001', p_staff,
          (p_day || ' 10:00')::timestamp at time zone 'Europe/Lisbon',
          (p_day || ' 10:45')::timestamp at time zone 'Europe/Lisbon',
          4000, p_status::public.appointment_status, p_source::public.appointment_source,
          p_source = 'staff', p_source = 'staff')
  returning id;
$$;
create table pg_temp.ids (k text primary key, v uuid);
grant all on pg_temp.ids to authenticated;
create function pg_temp.id(p_k text) returns uuid language sql as $$ select v from pg_temp.ids where k = p_k $$;
grant execute on function pg_temp.id(text) to authenticated, anon;
create function pg_temp.notices(p_client uuid, p_kind text, p_channel text default 'email')
returns integer language sql as $$
  select count(*)::int from public.message_outbox
   where client_id = p_client and kind::text = p_kind and channel::text = p_channel
$$;

-- Marcações feitas pela equipa (como administrador) não avisam sozinhas.
select pg_temp.act_as('a1620000-0000-0000-0000-000000000001');
insert into pg_temp.ids values
  ('s1', pg_temp.book('c1620000-0000-0000-0000-000000000001', '51620000-0000-0000-0000-000000000002', '2031-08-04')),
  ('s2', pg_temp.book('c1620000-0000-0000-0000-000000000001', '51620000-0000-0000-0000-000000000002', '2031-08-11')),
  ('b1', pg_temp.book('c1620000-0000-0000-0000-000000000002', '51620000-0000-0000-0000-000000000002', '2031-08-05'));
select is(pg_temp.notices('c1620000-0000-0000-0000-000000000001', 'booking_created'), 0,
  'marcação da equipa: sem aviso automático');

-- "Avisar o cliente" numa série: um só aviso por email com as duas datas.
set local role authenticated;
select is(public.messages_notify_booking(array[pg_temp.id('s1'), pg_temp.id('s2')], 'created'), 1,
  'série: um só aviso');
reset role;
select is((select (details ->> 'count')::int from public.message_outbox
            where client_id = 'c1620000-0000-0000-0000-000000000001' and kind = 'booking_created'), 2,
  'o aviso leva as duas datas');
select is(pg_temp.notices('c1620000-0000-0000-0000-000000000001', 'booking_created', 'sms'), 0,
  'avisos de marcação não vão por SMS');
set local role authenticated;
select is(public.messages_notify_booking(array[pg_temp.id('b1')], 'created'), 0,
  'cliente sem email: nada');
reset role;

-- Um profissional só avisa nas suas marcações.
select pg_temp.act_as('a1620000-0000-0000-0000-000000000003');
set local role authenticated;
select throws_ok($$ select public.messages_notify_booking(array[pg_temp.id('s1')], 'created') $$,
  '42501', null, 'outro profissional não avisa em marcações de colega');
reset role;
select pg_temp.act_as('a1620000-0000-0000-0000-000000000002');
set local role authenticated;
select is(public.messages_notify_booking(array[pg_temp.id('s1')], 'changed', '2031-08-03 09:00+00'), 1,
  'o próprio profissional avisa da mudança');
select throws_ok($$ select public.messages_notify_booking(array[pg_temp.id('s1')], 'outra') $$,
  '23514', null, 'tipo inválido');
reset role;
select is((select details ->> 'old' from public.message_outbox
            where client_id = 'c1620000-0000-0000-0000-000000000001' and kind = 'booking_changed') is not null,
  true, 'o aviso de mudança leva a hora antiga');

-- Notificações na app: o profissional liga neste aparelho.
select pg_temp.act_as('a1620000-0000-0000-0000-000000000002');
set local role authenticated;
select lives_ok($$ select public.push_subscribe('https://push.example.com/pro-1', repeat('k', 40), repeat('a', 16), 'Telemóvel') $$,
  'o profissional liga as notificações');
select is((select count(*)::int from public.push_subscriptions), 1, 'vê o seu aparelho');
reset role;
select pg_temp.act_as('a1620000-0000-0000-0000-000000000003');
set local role authenticated;
select is((select count(*)::int from public.push_subscriptions), 0, 'não vê aparelhos de colegas');
reset role;
-- A cliente também liga.
select pg_temp.act_as('a1620000-0000-0000-0000-000000000004');
set local role authenticated;
select lives_ok($$ select public.push_subscribe('https://push.example.com/ana-1', repeat('k', 40), repeat('a', 16), null) $$,
  'a cliente liga as notificações');
reset role;

-- Portal: a cliente marca (sessão da cliente) → aviso por email e na app + notificação ao profissional.
select pg_temp.act_as('a1620000-0000-0000-0000-000000000004');
insert into pg_temp.ids values
  ('p1', pg_temp.book('c1620000-0000-0000-0000-000000000001', '51620000-0000-0000-0000-000000000002',
                      '2031-08-06', 'confirmed', 'portal'));
select is((select count(*)::int from public.message_outbox
            where client_id = 'c1620000-0000-0000-0000-000000000001' and kind = 'booking_created'
              and details -> 'ids' ? pg_temp.id('p1')::text), 2,
  'portal: aviso por email e na app');
select is((select count(*)::int from public.message_outbox
            where staff_id = '51620000-0000-0000-0000-000000000002' and kind = 'staff_booking'
              and details ->> 'what' = 'created'), 1,
  'o profissional recebe notificação de marcação online');
select is((select details::text ~* 'fisio|ana' from public.message_outbox
            where staff_id = '51620000-0000-0000-0000-000000000002' and kind = 'staff_booking'), false,
  'a notificação da equipa não tem nome nem serviço');
-- Cancelar pelo portal.
update public.appointments set status = 'cancelled_on_time' where id = pg_temp.id('p1');
select is(pg_temp.notices('c1620000-0000-0000-0000-000000000001', 'booking_cancelled'), 1,
  'portal: aviso de cancelamento por email');
select is((select count(*)::int from public.message_outbox
            where staff_id = '51620000-0000-0000-0000-000000000002' and details ->> 'what' = 'cancelled'), 1,
  'o profissional sabe do cancelamento online');

-- Pedido online confirmado pela receção → aviso de marcação confirmada.
insert into pg_temp.ids values
  ('p2', pg_temp.book('c1620000-0000-0000-0000-000000000001', '51620000-0000-0000-0000-000000000002',
                      '2031-08-07', 'pending', 'portal'));
select is((select (details ->> 'pending')::boolean from public.message_outbox
            where kind = 'booking_created' and channel = 'email' and details -> 'ids' ? pg_temp.id('p2')::text), true,
  'pedido online: aviso de pedido recebido');
select pg_temp.act_as('a1620000-0000-0000-0000-000000000001');
update public.appointments set status = 'confirmed' where id = pg_temp.id('p2');
select is((select count(*)::int from public.message_outbox
            where kind = 'booking_created' and channel = 'email' and details -> 'ids' ? pg_temp.id('p2')::text
              and not (details ->> 'pending')::boolean), 1,
  'confirmado pela receção: aviso de marcação confirmada');

-- Lembrete na véspera também na app.
update public.message_settings set reminder_send_time = '10:00';
select ok(private.enqueue_reminders('2031-08-03 10:30'::timestamp at time zone 'Europe/Lisbon') >= 1, 'lembretes preparados');
select is(pg_temp.notices('c1620000-0000-0000-0000-000000000001', 'reminder', 'push'), 1,
  'lembrete na app para quem ligou as notificações');

-- O envio devolve o utilizador e os detalhes.
select is((select count(*)::int from public.messages_claim(200, '2031-08-01 10:00'::timestamp at time zone 'Europe/Lisbon')
            where kind = 'booking_created' and channel = 'push'
              and to_user = 'a1620000-0000-0000-0000-000000000004' and details ? 'times'), 2,
  'o envio sabe a quem mandar a notificação');

-- Campanhas: só quem autorizou.
insert into public.client_consents (client_id, purpose, granted, source) values
  ('c1620000-0000-0000-0000-000000000003', 'marketing_email', true, 'paper');
set local role authenticated;
select is(public.campaign_preview('email', 'all', 6::smallint), 1, 'só 1 cliente autorizou email');
select is(public.campaign_preview('sms', 'all', 6::smallint), 0, 'ninguém autorizou SMS');
insert into public.campaigns (id, name, channel, subject, body)
  values ('ca162000-0000-0000-0000-000000000001', 'Natal', 'email', 'Novidades', 'Olá {nome}, temos novidades.');
select is(public.campaign_send('ca162000-0000-0000-0000-000000000001'), 1, 'campanha enviada a 1');
select throws_ok($$ select public.campaign_send('ca162000-0000-0000-0000-000000000001') $$, '23514', null,
  'não se envia duas vezes');
update public.campaigns set body = 'mudado' where id = 'ca162000-0000-0000-0000-000000000001';
reset role;
select is((select body from public.campaigns where id = 'ca162000-0000-0000-0000-000000000001'),
  'Olá {nome}, temos novidades.', 'campanha enviada não muda');

-- Um profissional não faz campanhas.
select pg_temp.act_as('a1620000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ select public.campaign_preview('email', 'all', 6::smallint) $$, '42501', null,
  'profissional não vê campanhas');
reset role;

-- "Deixar de receber" sem sessão.
create temp table codes as select unsub_code from public.message_outbox where kind = 'campaign';
grant select on codes to anon;
set local role anon;
select is((select purpose::text from public.messages_unsubscribe_info((select unsub_code from codes))),
  'marketing_email', 'o link mostra o tipo de mensagem');
select is(public.messages_unsubscribe((select unsub_code from codes)), true, 'deixar de receber');
select is(public.messages_unsubscribe('0000000000000000'), false, 'código errado: nada');
reset role;
select is(private.consent_granted('c1620000-0000-0000-0000-000000000003', 'marketing_email'), false,
  'a autorização fica retirada');
create temp table claimed as select * from public.messages_claim(200, now());
select is((select status::text from public.message_outbox where kind = 'campaign'), 'skipped',
  'a mensagem ainda na fila já não sai');

select * from finish();
rollback;

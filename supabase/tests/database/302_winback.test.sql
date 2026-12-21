-- Chamar de volta quem deixou de vir: só email, só com autorização de promoções por email,
-- só pela última vinda (nada clínico), nunca Psicologia, um por ano, desligado por omissão.
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

insert into auth.users (id, email) values
  ('a3020000-0000-0000-0000-000000000001', 'admin@volta.pt'),
  ('a3020000-0000-0000-0000-000000000002', 'pro@volta.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('53020000-0000-0000-0000-000000000001', 'a3020000-0000-0000-0000-000000000001', 'Admin Volta', 'AdmV', 'admin@volta.pt', 'admin'),
  ('53020000-0000-0000-0000-000000000002', 'a3020000-0000-0000-0000-000000000002', 'Pro Volta', 'ProV', 'pro@volta.pt', 'clinician');
insert into public.services (id, discipline_id, name, duration_min, price_cents) values
  ('5e302000-0000-0000-0000-000000000001', 'physio', 'Fisio Volta', 60, 3000),
  ('5e302000-0000-0000-0000-000000000002', 'psychology', 'Psico Volta', 60, 3000);
insert into public.staff_services (staff_id, service_id) values
  ('53020000-0000-0000-0000-000000000002', '5e302000-0000-0000-0000-000000000001'),
  ('53020000-0000-0000-0000-000000000002', '5e302000-0000-0000-0000-000000000002');

-- A: veio há 6 meses e 5 dias, nada marcado → recebe.   B: igual, sem autorização.
-- C: igual, mas com marcação futura.                    D: veio há 2 meses.
-- E: veio há 2 anos (fora da janela).                   F: igual a A, mas já foi a Psicologia.
-- G: igual a A, sem email.
insert into public.clients (id, full_name, email) values
  ('c3020000-0000-0000-0000-00000000000a', 'Ana Volta', 'a@volta.pt'),
  ('c3020000-0000-0000-0000-00000000000b', 'Bia Volta', 'b@volta.pt'),
  ('c3020000-0000-0000-0000-00000000000c', 'Caio Volta', 'c@volta.pt'),
  ('c3020000-0000-0000-0000-00000000000d', 'Duda Volta', 'd@volta.pt'),
  ('c3020000-0000-0000-0000-00000000000e', 'Edu Volta', 'e@volta.pt'),
  ('c3020000-0000-0000-0000-00000000000f', 'Fred Volta', 'f@volta.pt'),
  ('c3020000-0000-0000-0000-000000000010', 'Gil Volta', null);
insert into public.client_consents (client_id, purpose, granted, source)
select id, 'marketing_email', true, 'reception' from public.clients
 where id::text like 'c3020000%' and id <> 'c3020000-0000-0000-0000-00000000000b';

create function pg_temp.appt(p_client text, p_at timestamptz, p_status text, p_svc int default 1)
returns void language sql as $$
  insert into public.appointments (client_id, service_id, staff_id, starts_at, ends_at, price_cents,
                                   status, source, allow_outside_hours, allow_overlap)
  values (('c3020000-0000-0000-0000-' || p_client)::uuid,
          ('5e302000-0000-0000-0000-00000000000' || p_svc)::uuid,
          '53020000-0000-0000-0000-000000000002',
          date_trunc('hour', p_at), date_trunc('hour', p_at) + interval '1 hour',
          3000, p_status::public.appointment_status, 'staff', true, true);
$$;
create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;
create function pg_temp.invites(p_client text)
returns int language sql as $$
  select count(*)::int from public.message_outbox
   where kind = 'winback' and client_id = ('c3020000-0000-0000-0000-' || p_client)::uuid;
$$;

select pg_temp.appt('00000000000a', now() - interval '6 months 5 days', 'completed');
select pg_temp.appt('00000000000b', now() - interval '6 months 5 days', 'completed');
select pg_temp.appt('00000000000c', now() - interval '6 months 5 days', 'completed');
select pg_temp.appt('00000000000c', now() + interval '5 days', 'confirmed');
select pg_temp.appt('00000000000d', now() - interval '2 months', 'completed');
select pg_temp.appt('00000000000e', now() - interval '2 years', 'completed');
select pg_temp.appt('00000000000f', now() - interval '1 year', 'completed', 2);
select pg_temp.appt('00000000000f', now() - interval '6 months 5 days', 'completed');
select pg_temp.appt('000000000010', now() - interval '6 months 5 days', 'completed');

-- 1. Desligado por omissão -------------------------------------------------------------------
select is(private.enqueue_winback(now()), 0, 'desligado por omissão: nada sai');

-- 2. Quem recebe -----------------------------------------------------------------------------
update public.message_settings set winback_enabled = true;
select is(private.enqueue_winback(now()), 1, 'ligado: um convite (A)');
select is(pg_temp.invites('00000000000a'), 1, '6 meses sem vir e nada marcado → recebe');
select is(pg_temp.invites('00000000000b'), 0, 'sem autorização de promoções → não recebe');
select is(pg_temp.invites('00000000000c'), 0, 'com marcação futura → não recebe');
select is(pg_temp.invites('00000000000d'), 0, 'veio há 2 meses → não recebe');
select is(pg_temp.invites('00000000000e'), 0, 'há 2 anos (fora da janela) → não recebe');
select is(pg_temp.invites('00000000000f'), 0, 'já teve Psicologia → nunca');
select is(pg_temp.invites('000000000010'), 0, 'sem email → não recebe');
select is((select channel::text || '/' || (unsub_code is not null)::text from public.message_outbox
            where kind = 'winback'), 'email/true', 'só por email e com «deixar de receber»');

-- 3. Um por ano ------------------------------------------------------------------------------
select is(private.enqueue_winback(now()), 0, 'repetir não manda outro');
select private.enqueue_winback(now() + interval '20 days');
select is(pg_temp.invites('00000000000a'), 1, 'nem semanas depois (A continua com um só)');
select is(pg_temp.invites('00000000000c'), 1, 'C: a marcação já passou e não marcou mais → recebe');
delete from public.message_outbox where client_id = 'c3020000-0000-0000-0000-00000000000c';

-- 4. Retirou a autorização ou marcou entretanto → não se envia ----------------------------------
update public.message_outbox set status = 'queued' where kind = 'winback';
select pg_temp.appt('00000000000a', now() + interval '3 days', 'confirmed');
select private.winback_outbox_skip(now());
select is((select status::text from public.message_outbox where kind = 'winback'), 'skipped',
          'marcou entretanto → não se envia');
update public.message_outbox set status = 'queued', error = null where kind = 'winback';
update public.appointments set status = 'cancelled_on_time'
 where client_id = 'c3020000-0000-0000-0000-00000000000a' and starts_at > now();
insert into public.client_consents (client_id, purpose, granted, source)
values ('c3020000-0000-0000-0000-00000000000a', 'marketing_email', false, 'reception');
select private.winback_outbox_skip(now());
select is((select status::text from public.message_outbox where kind = 'winback'), 'skipped',
          'retirou a autorização → não se envia');

-- 5. «Deixar de receber» pelo link do convite ---------------------------------------------------
insert into public.client_consents (client_id, purpose, granted, source)
values ('c3020000-0000-0000-0000-00000000000a', 'marketing_email', true, 'reception');
select is((select purpose::text from public.messages_unsubscribe_info(
            (select unsub_code from public.message_outbox where kind = 'winback'))),
          'marketing_email', 'o link do convite diz respeito às promoções por email');
select ok(public.messages_unsubscribe((select unsub_code from public.message_outbox where kind = 'winback')),
          'deixar de receber');
select ok(not private.consent_granted('c3020000-0000-0000-0000-00000000000a', 'marketing_email'),
          'fica sem autorização de promoções por email');

-- 6. Números para as Definições (só com messages.manage) ---------------------------------------
update public.message_outbox set status = 'sent' where kind = 'winback';
update public.message_outbox set created_at = now() - interval '1 day' where kind = 'winback';
insert into public.appointments (client_id, service_id, staff_id, starts_at, ends_at, price_cents,
                                 status, source, allow_outside_hours, allow_overlap)
values ('c3020000-0000-0000-0000-00000000000a', '5e302000-0000-0000-0000-000000000001',
        '53020000-0000-0000-0000-000000000002', date_trunc('hour', now() + interval '10 days'),
        date_trunc('hour', now() + interval '10 days') + interval '1 hour', 3000, 'confirmed', 'staff', true, true);
select pg_temp.act_as('a3020000-0000-0000-0000-000000000001');
set local role authenticated;
select is(public.winback_stats() ->> 'sent', '1', 'convites enviados');
select is(public.winback_stats() ->> 'returned', '1', 'voltaram a marcar depois do convite');
reset role;
select pg_temp.act_as('a3020000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ select public.winback_stats() $$, '42501', null, 'profissional não vê');
reset role;

select * from finish();
rollback;

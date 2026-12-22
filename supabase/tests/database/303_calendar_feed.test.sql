-- Agenda pessoal no calendário: só a própria pessoa, só horas (nada de clientes), link trocável.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id, email) values
  ('a3030000-0000-0000-0000-000000000001', 'pro1@cal.pt'),
  ('a3030000-0000-0000-0000-000000000002', 'pro2@cal.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('53030000-0000-0000-0000-000000000001', 'a3030000-0000-0000-0000-000000000001', 'Pro Um', 'P1', 'pro1@cal.pt', 'clinician'),
  ('53030000-0000-0000-0000-000000000002', 'a3030000-0000-0000-0000-000000000002', 'Pro Dois', 'P2', 'pro2@cal.pt', 'clinician');
insert into public.services (id, discipline_id, name, duration_min, price_cents) values
  ('5e303000-0000-0000-0000-000000000001', 'physio', 'Fisio Cal', 60, 3000);
insert into public.staff_services (staff_id, service_id) values
  ('53030000-0000-0000-0000-000000000001', '5e303000-0000-0000-0000-000000000001'),
  ('53030000-0000-0000-0000-000000000002', '5e303000-0000-0000-0000-000000000001');
insert into public.clients (id, full_name) values ('c3030000-0000-0000-0000-000000000001', 'Cliente Cal');

create function pg_temp.appt(p_staff int, p_days int, p_status text)
returns void language sql as $$
  insert into public.appointments (client_id, service_id, staff_id, starts_at, ends_at, price_cents,
                                   status, source, allow_outside_hours, allow_overlap)
  values ('c3030000-0000-0000-0000-000000000001', '5e303000-0000-0000-0000-000000000001',
          ('53030000-0000-0000-0000-00000000000' || p_staff)::uuid,
          date_trunc('day', now()) + make_interval(days => p_days, hours => 10),
          date_trunc('day', now()) + make_interval(days => p_days, hours => 11),
          3000, p_status::public.appointment_status, 'staff', true, true);
$$;
create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

select pg_temp.appt(1, 2, 'confirmed');
select pg_temp.appt(1, 3, 'cancelled_on_time');
select pg_temp.appt(1, -5, 'completed');
select pg_temp.appt(1, 400, 'confirmed');
select pg_temp.appt(2, 2, 'confirmed');
insert into public.agenda_blocks (staff_id, period, kind)
values ('53030000-0000-0000-0000-000000000001',
        tstzrange(date_trunc('day', now()) + interval '4 days 13 hours',
                  date_trunc('day', now()) + interval '4 days 14 hours'), 'lunch');

-- 1. O meu link -------------------------------------------------------------------------------
select pg_temp.act_as('a3030000-0000-0000-0000-000000000001');
set local role authenticated;
select is(public.calendar_feed_status(), '{}'::jsonb, 'ainda sem link');
select set_config('t.tok1', public.calendar_feed_token(false) ->> 'token', true);
select ok(current_setting('t.tok1') ~ '^[0-9a-f]{32}$', 'link criado com código aleatório');
select is(public.calendar_feed_token(false) ->> 'token', current_setting('t.tok1'), 'pedir outra vez dá o mesmo');
reset role;

-- 2. O que o link mostra (sem sessão) ----------------------------------------------------------
set local role anon;
select is((select count(*)::int from public.calendar_feed(current_setting('t.tok1'))), 3,
          'marcação, a feita e o bloqueio (sem canceladas, sem longe demais, sem as do colega)');
select throws_ok($$ select * from public.calendar_feed('0000000000000000000000000000000f') $$, 'P0002', null,
          'código errado → recusa');
select throws_ok($$ select * from public.calendar_feed('xpto') $$, 'P0002', null, 'código inválido → recusa');
reset role;
select ok((select last_used_at is not null from private.calendar_feeds
            where staff_id = '53030000-0000-0000-0000-000000000001'), 'fica registado quando foi usado');
select is((select array_agg(starts_at order by starts_at)::text from public.calendar_feed(current_setting('t.tok1'))),
          (select array_agg(x order by x)::text from (
             select starts_at x from public.appointments
              where staff_id = '53030000-0000-0000-0000-000000000001' and status <> 'cancelled_on_time'
                and starts_at < now() + interval '180 days'
             union all select date_trunc('day', now()) + interval '4 days 13 hours') q),
          'as horas certas');

-- 3. Criar link novo: o antigo deixa de funcionar ----------------------------------------------
select pg_temp.act_as('a3030000-0000-0000-0000-000000000001');
set local role authenticated;
select isnt(public.calendar_feed_token(true) ->> 'token', current_setting('t.tok1'), 'link novo');
reset role;
set local role anon;
select throws_ok(format('select * from public.calendar_feed(%L)', current_setting('t.tok1')), 'P0002', null,
          'o antigo deixa de funcionar');
reset role;

-- 4. Desligar e pessoa inativa -----------------------------------------------------------------
select pg_temp.act_as('a3030000-0000-0000-0000-000000000002');
set local role authenticated;
select public.calendar_feed_token(false);
select public.calendar_feed_off();
select is(public.calendar_feed_status(), '{}'::jsonb, 'desligado');
reset role;
select pg_temp.act_as('a3030000-0000-0000-0000-000000000001');
set local role authenticated;
select set_config('t.tok3', public.calendar_feed_token(false) ->> 'token', true);
reset role;
update public.staff_members set is_active = false where id = '53030000-0000-0000-0000-000000000001';
set local role anon;
select throws_ok(format('select * from public.calendar_feed(%L)', current_setting('t.tok3')), 'P0002', null,
          'pessoa inativa → recusa');
reset role;
select pg_temp.act_as('a3030000-0000-0000-0000-000000000001');
set local role authenticated;
select throws_ok($$ select public.calendar_feed_token(false) $$, '42501', null, 'pessoa inativa → recusa');
reset role;

select * from finish();
rollback;

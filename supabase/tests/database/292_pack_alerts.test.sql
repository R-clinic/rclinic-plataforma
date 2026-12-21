-- Aviso de pack a acabar: ≤ 2 sessões por marcar, prazo a ≤ 15 dias, pack todo usado só
-- enquanto a última sessão é recente; cancelados e fora do prazo não; só a equipa.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email) values
  ('a2920000-0000-0000-0000-000000000001', 'rec@packs.pt'),
  ('a2920000-0000-0000-0000-000000000002', 'cliente@packs.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('52920000-0000-0000-0000-000000000001', 'a2920000-0000-0000-0000-000000000001', 'Rec Packs', 'RecP', 'rec@packs.pt', 'reception'),
  ('52920000-0000-0000-0000-000000000002', null, 'Pro Packs', 'ProP', 'pro@packs.pt', 'clinician');
insert into public.services (id, discipline_id, name, duration_min, price_cents) values
  ('5e292000-0000-0000-0000-000000000001', 'physio', 'Fisio Packs', 60, 3000);
insert into public.staff_services (staff_id, service_id) values
  ('52920000-0000-0000-0000-000000000002', '5e292000-0000-0000-0000-000000000001');
insert into public.clients (id, full_name, user_id) values
  ('c2920000-0000-0000-0000-000000000001', 'Ana Packs', 'a2920000-0000-0000-0000-000000000002'),
  ('c2920000-0000-0000-0000-000000000002', 'Bruno Packs', null);
insert into public.pack_types (id, name, sessions, price_cents) values
  ('7a292000-0000-0000-0000-000000000001', 'Pack Alertas', 5, 15000);
insert into public.pack_type_services (pack_type_id, service_id) values
  ('7a292000-0000-0000-0000-000000000001', '5e292000-0000-0000-0000-000000000001');
-- A: 5 sessões, 3 usadas → restam 2 (aviso). B: 5, 0 usadas, acaba daqui a 10 dias (aviso).
-- C: 5, 0 usadas, acaba daqui a 60 dias (sem aviso). D: cancelado. E: 1 sessão usada há 5 dias (todo usado, aviso).
-- F (Bruno): 1 sessão usada há 60 dias (todo usado há muito: sem aviso).
insert into public.client_packs (id, client_id, pack_type_id, name, sessions_total, price_cents, starts_on, expires_on) values
  ('cb292000-0000-0000-0000-00000000000a', 'c2920000-0000-0000-0000-000000000001', '7a292000-0000-0000-0000-000000000001', 'Pack A', 5, 15000, current_date - 90, null),
  ('cb292000-0000-0000-0000-00000000000b', 'c2920000-0000-0000-0000-000000000001', '7a292000-0000-0000-0000-000000000001', 'Pack B', 5, 15000, current_date - 90, current_date + 10),
  ('cb292000-0000-0000-0000-00000000000c', 'c2920000-0000-0000-0000-000000000001', '7a292000-0000-0000-0000-000000000001', 'Pack C', 5, 15000, current_date - 90, current_date + 60),
  ('cb292000-0000-0000-0000-00000000000e', 'c2920000-0000-0000-0000-000000000001', '7a292000-0000-0000-0000-000000000001', 'Pack E', 1, 3000, current_date - 90, null),
  ('cb292000-0000-0000-0000-00000000000f', 'c2920000-0000-0000-0000-000000000002', '7a292000-0000-0000-0000-000000000001', 'Pack F', 1, 3000, current_date - 120, null);
insert into public.client_packs (id, client_id, pack_type_id, name, sessions_total, price_cents, starts_on, cancelled_at, cancel_reason) values
  ('cb292000-0000-0000-0000-00000000000d', 'c2920000-0000-0000-0000-000000000001', '7a292000-0000-0000-0000-000000000001', 'Pack D', 5, 15000, current_date - 90, now(), 'teste');

create function pg_temp.used(p_pack uuid, p_client uuid, p_days int)
returns void language sql as $$
  insert into public.appointments (client_id, service_id, staff_id, starts_at, ends_at, price_cents,
                                   status, allow_outside_hours, allow_overlap, client_pack_id)
  values (p_client, '5e292000-0000-0000-0000-000000000001', '52920000-0000-0000-0000-000000000002',
          date_trunc('hour', now()) - make_interval(days => p_days),
          date_trunc('hour', now()) - make_interval(days => p_days) + interval '1 hour',
          3000, 'completed', true, true, p_pack);
$$;
select pg_temp.used('cb292000-0000-0000-0000-00000000000a', 'c2920000-0000-0000-0000-000000000001', 3);
select pg_temp.used('cb292000-0000-0000-0000-00000000000a', 'c2920000-0000-0000-0000-000000000001', 10);
select pg_temp.used('cb292000-0000-0000-0000-00000000000a', 'c2920000-0000-0000-0000-000000000001', 20);
select pg_temp.used('cb292000-0000-0000-0000-00000000000e', 'c2920000-0000-0000-0000-000000000001', 5);
select pg_temp.used('cb292000-0000-0000-0000-00000000000f', 'c2920000-0000-0000-0000-000000000002', 60);

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;
create table pg_temp.r as select * from public.client_pack_alerts('{}'::uuid[]) limit 0;
grant all on pg_temp.r to authenticated;

select pg_temp.act_as('a2920000-0000-0000-0000-000000000001');
set local role authenticated;
insert into pg_temp.r select * from public.client_pack_alerts(
  array['c2920000-0000-0000-0000-000000000001', 'c2920000-0000-0000-0000-000000000002']::uuid[]);
reset role;

select is((select remaining from pg_temp.r where name = 'Pack A'), 2, 'restam 2 sessões: aviso');
select is((select expires_on from pg_temp.r where name = 'Pack B'), current_date + 10, 'acaba daqui a 10 dias: aviso');
select is((select count(*)::int from pg_temp.r where name = 'Pack C'), 0, 'prazo longe e sessões de sobra: sem aviso');
select is((select count(*)::int from pg_temp.r where name = 'Pack D'), 0, 'cancelado: sem aviso');
select is((select remaining from pg_temp.r where name = 'Pack E'), 0, 'todo usado há pouco: aviso');
select is((select count(*)::int from pg_temp.r where name = 'Pack F'), 0, 'todo usado há muito: sem aviso');
select is((select count(*)::int from pg_temp.r), 3, 'só os três avisos');

-- O cliente (não é da equipa) não vê nada; o anónimo não pode chamar.
select pg_temp.act_as('a2920000-0000-0000-0000-000000000002');
set local role authenticated;
select is((select count(*)::int from public.client_pack_alerts(array['c2920000-0000-0000-0000-000000000001']::uuid[])), 0,
  'o cliente não lê os avisos da equipa');
reset role;
set local role anon;
select throws_ok($$ select * from public.client_pack_alerts(array['c2920000-0000-0000-0000-000000000001']::uuid[]) $$,
  '42501', null, 'anónimo não pode chamar');
reset role;

select * from finish();
rollback;

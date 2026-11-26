-- Portal do cliente: registo, horas livres, marcar, cancelar e reagendar.
begin;
create extension if not exists pgtap with schema extensions;
select plan(33);

-- Dia de teste: daqui a 7 dias (hora de Lisboa).
create temp table t_day as select ((now() at time zone 'Europe/Lisbon')::date + 7) as d;
grant select on t_day to authenticated, anon;

insert into auth.users (id, email, email_confirmed_at) values
  ('a7000000-0000-0000-0000-000000000001', 'ana@portal.pt',   now()),  -- já é cliente (ficha da receção)
  ('a7000000-0000-0000-0000-000000000002', 'bruno@portal.pt', now()),  -- novo
  ('a7000000-0000-0000-0000-000000000003', 'nao@portal.pt',   null),   -- email por confirmar
  ('a7000000-0000-0000-0000-000000000004', 'jovem@portal.pt', now()),  -- menor de 16
  ('a7000000-0000-0000-0000-000000000005', 'pro@portal.pt',   now());  -- equipa

insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('57000000-0000-0000-0000-000000000001', 'a7000000-0000-0000-0000-000000000005', 'Pro Portal', 'Pro', 'pro@portal.pt', 'clinician'),
  ('57000000-0000-0000-0000-000000000002', null, 'Pro Dois', 'Pro2', 'pro2@portal.pt', 'clinician');
insert into public.working_hours (staff_id, weekday, start_time, end_time)
select s, w, '08:00', '20:00'
  from unnest(array['57000000-0000-0000-0000-000000000001'::uuid, '57000000-0000-0000-0000-000000000002'::uuid]) s,
       generate_series(1, 7) w;

insert into public.services (id, discipline_id, name, duration_min, price_cents, online_booking, requires_confirmation) values
  ('5e700000-0000-0000-0000-000000000001', 'physio', 'Sessão online',   45, 3500, 'everyone',         false),
  ('5e700000-0000-0000-0000-000000000002', 'physio', 'Só equipa',       45, 3500, 'staff_only',       false),
  ('5e700000-0000-0000-0000-000000000003', 'physio', 'Só clientes',     45, 3500, 'existing_clients', false),
  ('5e700000-0000-0000-0000-000000000004', 'physio', 'Com confirmação', 30, 2000, 'everyone',         true);
insert into public.staff_services (staff_id, service_id)
select s, v
  from unnest(array['57000000-0000-0000-0000-000000000001'::uuid, '57000000-0000-0000-0000-000000000002'::uuid]) s,
       unnest(array['5e700000-0000-0000-0000-000000000001'::uuid, '5e700000-0000-0000-0000-000000000002'::uuid,
                     '5e700000-0000-0000-0000-000000000003'::uuid, '5e700000-0000-0000-0000-000000000004'::uuid]) v;

-- A Ana já tem ficha (criada pela receção), com o mesmo email.
insert into public.clients (id, full_name, email, phone_e164) values
  ('c7000000-0000-0000-0000-000000000001', 'Ana Ficha', 'ANA@portal.pt', '+351910000001');

-- Só os serviços deste teste estão abertos ao portal (o seed tem outros).
update public.services set online_booking = 'staff_only' where id::text not like '5e700000%';

create function pg_temp.as_system()
returns void language sql as $$ select set_config('request.jwt.claims', '', true); $$;

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

-- 1. Anónimos não chegam ao portal --------------------------------------------
set local role anon;
select throws_ok($$ select public.portal_services() $$, '42501', null, 'anónimo não vê serviços');
select throws_ok($$ select public.portal_book('5e700000-0000-0000-0000-000000000001', null, now()) $$,
  '42501', null, 'anónimo não marca');
reset role;

-- 2. Portal fechado ------------------------------------------------------------
update public.portal_settings set is_open = false;
select pg_temp.act_as('a7000000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ select public.portal_register('Bruno', '+351910000002', '1990-01-01') $$,
  '23514', 'O portal ainda não está aberto.', 'portal fechado: não regista');
reset role;
update public.portal_settings set is_open = true;

-- 3. Registo -------------------------------------------------------------------
select pg_temp.act_as('a7000000-0000-0000-0000-000000000003');
set local role authenticated;
select throws_ok($$ select public.portal_register('Nao', null, '1990-01-01') $$,
  '23514', 'Confirma primeiro o teu email.', 'email por confirmar: não regista');
reset role;

select pg_temp.act_as('a7000000-0000-0000-0000-000000000004');
set local role authenticated;
select throws_ok($$ select public.portal_register('Jovem', null, (current_date - interval '15 years')::date) $$,
  '23514', 'É preciso ter pelo menos 16 anos para criar conta.', 'menor de 16: não regista');
reset role;

select pg_temp.act_as('a7000000-0000-0000-0000-000000000005');
set local role authenticated;
select throws_ok($$ select public.portal_register('Pro', null, '1980-01-01') $$,
  '23514', 'Esta conta é da equipa.', 'conta da equipa não usa o portal');
reset role;

select pg_temp.act_as('a7000000-0000-0000-0000-000000000001');
set local role authenticated;
select is(public.portal_register('Ana Nova', '+351910000009', '1985-05-05'),
  'c7000000-0000-0000-0000-000000000001'::uuid, 'mesmo email: liga à ficha que já existe');
select is(public.portal_register('Ana Outra', null, '1985-05-05'),
  'c7000000-0000-0000-0000-000000000001'::uuid, 'registar outra vez devolve a mesma ficha');
select is((select full_name from public.portal_me()), 'Ana Ficha', 'os dados da receção mantêm-se');
select is((select count(*)::int from public.clients), 0, 'o cliente não lê a tabela de clientes diretamente');
select is((select count(*)::int from public.appointments), 0, 'nem a de marcações');
reset role;

select pg_temp.act_as('a7000000-0000-0000-0000-000000000002');
set local role authenticated;
select isnt(public.portal_register('Bruno Novo', '+351910000002', '1990-01-01'), null, 'cliente novo: ficha criada');
reset role;
select is((select email from public.clients where user_id = 'a7000000-0000-0000-0000-000000000002'),
  'bruno@portal.pt', 'ficha nova com o email da conta');

-- 4. Serviços visíveis ---------------------------------------------------------
select pg_temp.act_as('a7000000-0000-0000-0000-000000000002');
set local role authenticated;
select is((select array_agg(name order by name) from public.portal_services()),
  array['Com confirmação', 'Sessão online'], 'só os serviços abertos a todos');
reset role;
-- A Ana já foi atendida → também vê o "Só clientes".
select pg_temp.as_system();
insert into public.appointments (client_id, service_id, staff_id, starts_at, ends_at, status, allow_outside_hours)
values ('c7000000-0000-0000-0000-000000000001', '5e700000-0000-0000-0000-000000000002',
        '57000000-0000-0000-0000-000000000002', now() - interval '30 days',
        now() - interval '30 days' + interval '45 minutes', 'completed', true);
select pg_temp.act_as('a7000000-0000-0000-0000-000000000001');
set local role authenticated;
select ok('Só clientes' = any (select name from public.portal_services()), 'quem já é cliente vê o serviço só para clientes');
reset role;

-- 5. Horas livres --------------------------------------------------------------
-- O Pro está ocupado das 09:00 às 10:00 desse dia.
select pg_temp.as_system();
insert into public.appointments (client_id, service_id, staff_id, starts_at, ends_at, status)
select 'c7000000-0000-0000-0000-000000000001', '5e700000-0000-0000-0000-000000000002',
       '57000000-0000-0000-0000-000000000001',
       (d + time '09:00') at time zone 'Europe/Lisbon', (d + time '09:45') at time zone 'Europe/Lisbon', 'confirmed'
  from t_day;

select pg_temp.act_as('a7000000-0000-0000-0000-000000000002');
set local role authenticated;
select is((select min(starts_at) from public.portal_available_slots('5e700000-0000-0000-0000-000000000001', '57000000-0000-0000-0000-000000000001', (select d from t_day))),
  (select (d + time '08:00') at time zone 'Europe/Lisbon' from t_day), 'primeira hora livre às 08:00');
select ok(not exists (select 1 from public.portal_available_slots('5e700000-0000-0000-0000-000000000001', '57000000-0000-0000-0000-000000000001', (select d from t_day))
                       where starts_at = (select (d + time '09:00') at time zone 'Europe/Lisbon' from t_day)),
  'hora ocupada do profissional não aparece');
select ok(exists (select 1 from public.portal_available_slots('5e700000-0000-0000-0000-000000000001', null, (select d from t_day))
                   where starts_at = (select (d + time '09:00') at time zone 'Europe/Lisbon' from t_day)),
  '"qualquer um": às 09:00 há outro profissional livre');
select ok(not exists (select 1 from public.portal_available_slots('5e700000-0000-0000-0000-000000000001', null, (select d from t_day))
                       where starts_at > (select (d + time '19:15') at time zone 'Europe/Lisbon' from t_day)),
  'a sessão tem de acabar dentro do horário (última às 19:15)');
select is((select count(*)::int from public.portal_available_slots('5e700000-0000-0000-0000-000000000001', null,
            ((now() at time zone 'Europe/Lisbon')::date + 61))), 0, 'mais de 60 dias: sem horas');
select is((select count(*)::int from public.portal_available_slots('5e700000-0000-0000-0000-000000000002', null, (select d from t_day))),
  0, 'serviço só da equipa: sem horas no portal');

-- 6. Marcar --------------------------------------------------------------------
create temp table t_ids (k text primary key, id uuid);
grant all on t_ids to authenticated;
insert into t_ids select 'bruno', public.portal_book('5e700000-0000-0000-0000-000000000001', '57000000-0000-0000-0000-000000000001',
  (select (d + time '10:00') at time zone 'Europe/Lisbon' from t_day));
reset role;
select results_eq(
  $$ select status::text, source::text, price_cents from public.appointments where id = (select id from t_ids where k = 'bruno') $$,
  $$ values ('confirmed', 'portal', 3500) $$, 'marcação online confirmada, origem portal, preço do serviço');

select pg_temp.act_as('a7000000-0000-0000-0000-000000000001');
set local role authenticated;
select throws_ok($$ select public.portal_book('5e700000-0000-0000-0000-000000000001', '57000000-0000-0000-0000-000000000001',
  (select (d + time '10:00') at time zone 'Europe/Lisbon' from t_day)) $$,
  '23514', 'Essa hora já não está livre. Escolhe outra.', 'a mesma hora não se marca duas vezes');
select throws_ok($$ select public.portal_book('5e700000-0000-0000-0000-000000000001', null, now() + interval '1 hour') $$,
  '23514', 'Essa hora já não está livre. Escolhe outra.', 'menos de 2 h de antecedência: recusado');
insert into t_ids select 'pendente', public.portal_book('5e700000-0000-0000-0000-000000000004', null,
  (select (d + time '15:00') at time zone 'Europe/Lisbon' from t_day));
reset role;
select is((select status::text from public.appointments where id = (select id from t_ids where k = 'pendente')),
  'pending', 'serviço com confirmação: fica por confirmar');

-- 7. As minhas marcações, cancelar e reagendar ----------------------------------
select pg_temp.act_as('a7000000-0000-0000-0000-000000000001');
set local role authenticated;
select ok(not exists (select 1 from public.portal_my_appointments() where id = (select id from t_ids where k = 'bruno')),
  'não vejo as marcações dos outros');
select throws_ok($$ select public.portal_cancel((select id from t_ids where k = 'bruno')) $$,
  '23514', 'Marcação não encontrada.', 'não cancelo as marcações dos outros');
reset role;

select pg_temp.act_as('a7000000-0000-0000-0000-000000000002');
set local role authenticated;
select lives_ok($$ select public.portal_reschedule((select id from t_ids where k = 'bruno'), null,
  (select (d + time '11:00') at time zone 'Europe/Lisbon' from t_day)) $$, 'reagendar para outra hora livre');
reset role;
select is((select starts_at from public.appointments where id = (select id from t_ids where k = 'bruno')),
  (select (d + time '11:00') at time zone 'Europe/Lisbon' from t_day), 'a marcação mudou de hora');

select pg_temp.act_as('a7000000-0000-0000-0000-000000000002');
set local role authenticated;
select lives_ok($$ select public.portal_cancel((select id from t_ids where k = 'bruno')) $$, 'cancelar com tempo');
reset role;
select is((select status::text from public.appointments where id = (select id from t_ids where k = 'bruno')),
  'cancelled_on_time', 'cancelada a tempo');

-- Marcação daqui a 6 h (feita pela receção): já não se cancela no portal.
select pg_temp.as_system();
with x as (
  insert into public.appointments (client_id, service_id, staff_id, starts_at, ends_at, status, allow_outside_hours)
  select id, '5e700000-0000-0000-0000-000000000001', '57000000-0000-0000-0000-000000000002',
         now() + interval '6 hours', now() + interval '6 hours 45 minutes', 'confirmed', true
    from public.clients where user_id = 'a7000000-0000-0000-0000-000000000002'
  returning id)
insert into t_ids select 'cedo', id from x;
select pg_temp.act_as('a7000000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ select public.portal_cancel((select id from t_ids where k = 'cedo')) $$,
  '23514', 'Falta pouco tempo para a marcação: liga para a receção para cancelar ou mudar.',
  'menos de 12 h: só pela receção');
select is((select can_change from public.portal_my_appointments() where id = (select id from t_ids where k = 'cedo')),
  false, 'o portal mostra que já não se pode alterar');
reset role;

select * from finish();
rollback;

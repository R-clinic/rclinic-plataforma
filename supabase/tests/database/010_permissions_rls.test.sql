-- Quem vê o quê: cada perfil só vê o que lhe compete.
begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

-- ---------------------------------------------------------------------------
-- Dados de teste
-- ---------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-00000000000a', 'admin@teste.pt'),
  ('a0000000-0000-0000-0000-00000000000b', 'rececao@teste.pt'),
  ('a0000000-0000-0000-0000-00000000000c', 'rodrigo@teste.pt'),
  ('a0000000-0000-0000-0000-00000000000d', 'marta@teste.pt'),
  ('a0000000-0000-0000-0000-00000000000e', 'sofia@teste.pt'),
  ('a0000000-0000-0000-0000-00000000000f', 'cliente@teste.pt');

insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('50000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-00000000000a', 'Admin Teste', 'Admin', 'admin@teste.pt', 'admin'),
  ('50000000-0000-0000-0000-00000000000b', 'a0000000-0000-0000-0000-00000000000b', 'Joana Teste', 'Joana', 'rececao@teste.pt', 'reception'),
  ('50000000-0000-0000-0000-00000000000c', 'a0000000-0000-0000-0000-00000000000c', 'Rodrigo Teste', 'Rodrigo', 'rodrigo@teste.pt', 'clinician'),
  ('50000000-0000-0000-0000-00000000000d', 'a0000000-0000-0000-0000-00000000000d', 'Marta Teste', 'Marta', 'marta@teste.pt', 'clinician'),
  ('50000000-0000-0000-0000-00000000000e', 'a0000000-0000-0000-0000-00000000000e', 'Sofia Teste', 'Sofia', 'sofia@teste.pt', 'pilates_instructor');

insert into public.services (id, discipline_id, name, duration_min) values
  ('5e000000-0000-0000-0000-000000000001', 'physio', 'Teste — seguimento', 45);
insert into public.staff_services (staff_id, service_id) values
  ('50000000-0000-0000-0000-00000000000c', '5e000000-0000-0000-0000-000000000001'),
  ('50000000-0000-0000-0000-00000000000d', '5e000000-0000-0000-0000-000000000001');
insert into public.working_hours (staff_id, weekday, start_time, end_time)
select s, d, '08:00', '20:00'
  from unnest(array['50000000-0000-0000-0000-00000000000c', '50000000-0000-0000-0000-00000000000d']::uuid[]) s,
       generate_series(1, 6) d;

insert into public.clients (id, full_name) values
  ('c0000000-0000-0000-0000-000000000001', 'Cliente Teste');

insert into public.appointments (id, client_id, service_id, staff_id, starts_at, ends_at) values
  ('ab000000-0000-0000-0000-00000000000c', 'c0000000-0000-0000-0000-000000000001', '5e000000-0000-0000-0000-000000000001',
   '50000000-0000-0000-0000-00000000000c', '2027-01-11 10:00 Europe/Lisbon', '2027-01-11 10:45 Europe/Lisbon'),
  ('ab000000-0000-0000-0000-00000000000d', 'c0000000-0000-0000-0000-000000000001', '5e000000-0000-0000-0000-000000000001',
   '50000000-0000-0000-0000-00000000000d', '2027-01-11 10:00 Europe/Lisbon', '2027-01-11 10:45 Europe/Lisbon');

-- Simula uma sessão (utilizador + nível de autenticação). Chamar como postgres.
create function pg_temp.act_as(p_uid uuid, p_aal text default 'aal2')
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal)::text, true);
$$;

-- ---------------------------------------------------------------------------
-- Anónimos e não-equipa
-- ---------------------------------------------------------------------------
set local role anon;
select throws_ok($$ select * from public.clients $$, '42501', null, 'anónimo: sem acesso a clientes');
select throws_ok($$ select * from public.appointments $$, '42501', null, 'anónimo: sem acesso a marcações');
reset role;

select pg_temp.act_as('a0000000-0000-0000-0000-00000000000f');
set local role authenticated;
select is((select count(*)::int from public.clients), 0, 'cliente (não-equipa): não vê clientes');
select is((select count(*)::int from public.appointments), 0, 'cliente (não-equipa): não vê marcações');
select is((select count(*)::int from public.services), 0, 'cliente (não-equipa): não vê serviços internos');
select is((select count(*)::int from public.staff_members), 0, 'cliente (não-equipa): não vê a equipa');
reset role;

-- ---------------------------------------------------------------------------
-- Receção
-- ---------------------------------------------------------------------------
update private.auth_settings set require_mfa = true;
select pg_temp.act_as('a0000000-0000-0000-0000-00000000000b', 'aal1');
set local role authenticated;
select is((select count(*)::int from public.clients), 0, '2.º fator exigido e sem código: receção não vê clientes');
select is((select count(*)::int from public.staff_members), 1, '2.º fator exigido e sem código: só vê a própria linha da equipa');
reset role;
update private.auth_settings set require_mfa = false;

select pg_temp.act_as('a0000000-0000-0000-0000-00000000000b');
set local role authenticated;
select is((select count(*)::int from public.appointments where client_id = 'c0000000-0000-0000-0000-000000000001'), 2, 'receção: vê as marcações de todos');
select is((select count(*)::int from public.clients where id = 'c0000000-0000-0000-0000-000000000001'), 1, 'receção: vê clientes');
select lives_ok($$ insert into public.clients (full_name) values ('Novo Cliente') $$, 'receção: cria clientes');
select throws_ok(
  $$ insert into public.services (discipline_id, name, duration_min) values ('physio', 'X', 30) $$,
  '42501', null, 'receção: não cria serviços');
select throws_ok($$ select * from audit.log $$, '42501', null, 'receção: não lê o registo de auditoria');
reset role;

-- ---------------------------------------------------------------------------
-- Profissional (Rodrigo)
-- ---------------------------------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-00000000000c');
set local role authenticated;
select is((select count(*)::int from public.appointments), 1, 'profissional: só vê as próprias marcações');
select is((select staff_id::text from public.appointments), '50000000-0000-0000-0000-00000000000c', 'profissional: a marcação que vê é a sua');
update public.appointments set internal_note = 'mexido' where id = 'ab000000-0000-0000-0000-00000000000d';
update public.appointments set internal_note = 'nota minha' where id = 'ab000000-0000-0000-0000-00000000000c';
select throws_ok(
  $$ insert into public.appointments (client_id, service_id, staff_id, starts_at, ends_at)
     values ('c0000000-0000-0000-0000-000000000001', '5e000000-0000-0000-0000-000000000001',
             '50000000-0000-0000-0000-00000000000d', '2027-01-11 15:00 Europe/Lisbon', '2027-01-11 15:45 Europe/Lisbon') $$,
  '42501', null, 'profissional: não marca na agenda de um colega');
select is((select count(*)::int from public.staff_permission_overrides), 0, 'profissional: não vê exceções de outros');
reset role;

select is((select internal_note from public.appointments where id = 'ab000000-0000-0000-0000-00000000000d'), null,
  'profissional: não altera marcações de um colega');
select is((select internal_note from public.appointments where id = 'ab000000-0000-0000-0000-00000000000c'), 'nota minha',
  'profissional: altera as próprias marcações');

-- O administrador dá ao Rodrigo a permissão de ver a agenda de todos.
insert into public.staff_permission_overrides (staff_id, permission_code, granted)
values ('50000000-0000-0000-0000-00000000000c', 'agenda.view_all', true);
select pg_temp.act_as('a0000000-0000-0000-0000-00000000000c');
set local role authenticated;
select is((select count(*)::int from public.appointments where client_id = 'c0000000-0000-0000-0000-000000000001'), 2, 'profissional com permissão extra: vê a agenda de todos');
reset role;

-- ---------------------------------------------------------------------------
-- Exceção que TIRA uma permissão
-- ---------------------------------------------------------------------------
insert into public.staff_permission_overrides (staff_id, permission_code, granted)
values ('50000000-0000-0000-0000-00000000000b', 'clients.view', false);
select pg_temp.act_as('a0000000-0000-0000-0000-00000000000b');
set local role authenticated;
select is((select count(*)::int from public.clients), 0, 'receção com permissão retirada: deixa de ver clientes');
reset role;

-- ---------------------------------------------------------------------------
-- Instrutor de Pilates
-- ---------------------------------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-00000000000e');
set local role authenticated;
select is((select count(*)::int from public.appointments), 0, 'instrutor: não vê marcações de outros');
select throws_ok($$ insert into public.clients (full_name) values ('X Y') $$, '42501', null, 'instrutor: não cria clientes');
reset role;

-- ---------------------------------------------------------------------------
-- Administrador
-- ---------------------------------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-00000000000a');
set local role authenticated;
select is((select count(*)::int from public.appointments where client_id = 'c0000000-0000-0000-0000-000000000001'), 2,
  'administrador: vê as marcações de todos');
select is((select count(*)::int from public.clients where id = 'c0000000-0000-0000-0000-000000000001'), 1,
  'administrador: vê os clientes');
select is((select count(*)::int from public.staff_members where email like '%@teste.pt'), 5,
  'administrador: vê toda a equipa');
select lives_ok(
  $$ insert into public.services (discipline_id, name, duration_min) values ('physio', 'Serviço novo', 30) $$,
  'administrador: cria serviços');
select is((select count(*)::int from public.staff_permission_overrides), 2, 'administrador: vê todas as exceções');
select lives_ok(
  $$ update public.staff_members set calendar_color = '#2f7d5b' where id = '50000000-0000-0000-0000-00000000000c' $$,
  'administrador: muda a cor de um profissional');
reset role;

select is((select calendar_color from public.staff_members where id = '50000000-0000-0000-0000-00000000000c'), '#2f7d5b',
  'a cor do profissional ficou gravada');

-- Auditoria: as alterações ficaram registadas com o autor.
select ok(
  exists (select 1 from audit.log
           where table_name = 'staff_members' and action = 'UPDATE'
             and actor_id = 'a0000000-0000-0000-0000-00000000000a'
             and changed_columns @> array['calendar_color']),
  'auditoria: a mudança de cor ficou registada com o autor');

select * from finish();
rollback;

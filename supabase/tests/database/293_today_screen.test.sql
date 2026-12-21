-- Ecrã «Hoje»: dívida por cliente (só payments.manage), questionário por preencher (só a
-- equipa, só clientes com conta) e aniversários (só clients.view).
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email) values
  ('a2930000-0000-0000-0000-000000000001', 'rec@hoje.pt'),
  ('a2930000-0000-0000-0000-000000000002', 'pro@hoje.pt'),
  ('a2930000-0000-0000-0000-000000000003', 'cliente@hoje.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('52930000-0000-0000-0000-000000000001', 'a2930000-0000-0000-0000-000000000001', 'Rec Hoje', 'RecH', 'rec@hoje.pt', 'reception'),
  ('52930000-0000-0000-0000-000000000002', 'a2930000-0000-0000-0000-000000000002', 'Pro Hoje', 'ProH', 'pro@hoje.pt', 'pilates_instructor');
insert into public.services (id, discipline_id, name, duration_min, price_cents) values
  ('5e293000-0000-0000-0000-000000000001', 'physio', 'Fisio Hoje', 60, 3000);
insert into public.staff_services (staff_id, service_id) values
  ('52930000-0000-0000-0000-000000000002', '5e293000-0000-0000-0000-000000000001');
insert into public.clients (id, full_name, user_id, birth_date) values
  ('c2930000-0000-0000-0000-000000000001', 'Ana Hoje', 'a2930000-0000-0000-0000-000000000003', current_date - interval '40 years'),
  ('c2930000-0000-0000-0000-000000000002', 'Bruno Hoje', null, current_date - interval '30 years 1 day');
-- Ana: consulta concluída ontem sem pagamento (dívida 30 €) e consulta hoje (questionário por preencher).
-- Bruno: consulta hoje, sem conta na área de cliente (não conta como questionário por preencher).
insert into public.appointments (id, client_id, service_id, staff_id, starts_at, ends_at, price_cents,
                                 status, allow_outside_hours, allow_overlap) values
  ('ab293000-0000-0000-0000-000000000001', 'c2930000-0000-0000-0000-000000000001', '5e293000-0000-0000-0000-000000000001',
   '52930000-0000-0000-0000-000000000002', date_trunc('hour', now()) - interval '1 day',
   date_trunc('hour', now()) - interval '23 hours', 3000, 'completed', true, true),
  ('ab293000-0000-0000-0000-000000000002', 'c2930000-0000-0000-0000-000000000001', '5e293000-0000-0000-0000-000000000001',
   '52930000-0000-0000-0000-000000000002', date_trunc('hour', now()) + interval '2 hours',
   date_trunc('hour', now()) + interval '3 hours', 3000, 'confirmed', true, true),
  ('ab293000-0000-0000-0000-000000000003', 'c2930000-0000-0000-0000-000000000002', '5e293000-0000-0000-0000-000000000001',
   '52930000-0000-0000-0000-000000000002', date_trunc('hour', now()) + interval '4 hours',
   date_trunc('hour', now()) + interval '5 hours', 3000, 'confirmed', true, true);

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

-- Receção --------------------------------------------------------------------------------------
select pg_temp.act_as('a2930000-0000-0000-0000-000000000001');
set local role authenticated;
select results_eq(
  $$ select client_id, debt_cents from public.client_debts(
       array['c2930000-0000-0000-0000-000000000001', 'c2930000-0000-0000-0000-000000000002']::uuid[]) $$,
  $$ values ('c2930000-0000-0000-0000-000000000001'::uuid, 3000) $$,
  'receção: só quem deve aparece, com o valor');
select results_eq(
  $$ select appointment_id from public.appointment_questionnaire_pending(
       array['ab293000-0000-0000-0000-000000000002', 'ab293000-0000-0000-0000-000000000003']::uuid[]) $$,
  $$ values ('ab293000-0000-0000-0000-000000000002'::uuid) $$,
  'questionário por preencher: só quem tem conta na área de cliente');
select is((select count(*)::int from public.clients_birthdays(current_date) where full_name = 'Ana Hoje'), 1,
  'a Ana faz anos hoje');
select is((select age from public.clients_birthdays(current_date) where full_name = 'Ana Hoje'), 40, 'com a idade');
select is((select count(*)::int from public.clients_birthdays(current_date) where full_name = 'Bruno Hoje'), 0,
  'o Bruno não faz anos hoje');
reset role;

-- Questionário preenchido deixa de aparecer.
insert into clinical.questionnaires (client_id, appointment_id, discipline_id, template_name, fields)
values ('c2930000-0000-0000-0000-000000000001', 'ab293000-0000-0000-0000-000000000002', 'physio', 'Q', '[]');
select pg_temp.act_as('a2930000-0000-0000-0000-000000000001');
set local role authenticated;
select is((select count(*)::int from public.appointment_questionnaire_pending(
  array['ab293000-0000-0000-0000-000000000002']::uuid[])), 0, 'preenchido: já não aparece');
reset role;

-- Instrutor (sem payments.manage) não vê dívidas; o cliente e o anónimo não veem nada.
select pg_temp.act_as('a2930000-0000-0000-0000-000000000002');
set local role authenticated;
select is((select count(*)::int from public.client_debts(array['c2930000-0000-0000-0000-000000000001']::uuid[])), 0,
  'sem payments.manage: sem dívidas');
reset role;
select pg_temp.act_as('a2930000-0000-0000-0000-000000000003');
set local role authenticated;
select is((select count(*)::int from public.clients_birthdays(current_date)), 0, 'cliente: sem aniversários');
select is((select count(*)::int from public.appointment_questionnaire_pending(
  array['ab293000-0000-0000-0000-000000000003']::uuid[])), 0, 'cliente: sem questionários');
reset role;
set local role anon;
select throws_ok($$ select * from public.client_debts(array['c2930000-0000-0000-0000-000000000001']::uuid[]) $$,
  '42501', null, 'anónimo não pode chamar');
reset role;

select * from finish();
rollback;

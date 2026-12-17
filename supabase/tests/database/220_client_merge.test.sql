-- Juntar fichas duplicadas: tudo passa para a ficha que fica, campos vazios preenchidos,
-- a repetida fica desativada e registada; recusa sem permissão e com Pilates em simultâneo.
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

insert into auth.users (id, email) values
  ('a2200000-0000-0000-0000-000000000001', 'adm@jf.pt'),
  ('a2200000-0000-0000-0000-000000000002', 'rec@jf.pt'),
  ('a2200000-0000-0000-0000-000000000003', 'portal-b@jf.pt'),
  ('a2200000-0000-0000-0000-000000000004', 'portal-c@jf.pt'),
  ('a2200000-0000-0000-0000-000000000005', 'portal-d@jf.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('52200000-0000-0000-0000-000000000001', 'a2200000-0000-0000-0000-000000000001', 'Adm JF', 'AdmJF', 'adm@jf.pt', 'admin'),
  ('52200000-0000-0000-0000-000000000002', 'a2200000-0000-0000-0000-000000000002', 'Rec JF', 'RecJF', 'rec@jf.pt', 'reception'),
  ('52200000-0000-0000-0000-000000000003', null, 'Pro JF', 'ProJF', 'pro@jf.pt', 'clinician');
insert into public.services (id, discipline_id, name, duration_min, price_cents) values
  ('5e220000-0000-0000-0000-000000000001', 'physio', 'Fisio JF', 60, 4000);
insert into public.staff_services (staff_id, service_id) values
  ('52200000-0000-0000-0000-000000000003', '5e220000-0000-0000-0000-000000000001') on conflict do nothing;

insert into public.clients (id, full_name, phone_e164, nif, user_id) values
  ('c2200000-0000-0000-0000-00000000000a', 'Ana Junta', '+351911111111', null, null),
  ('c2200000-0000-0000-0000-00000000000b', 'Ana Junta (repetida)', '+351922222222', '123456789',
   'a2200000-0000-0000-0000-000000000003'),
  ('c2200000-0000-0000-0000-00000000000c', 'Carla Conta', null, null, 'a2200000-0000-0000-0000-000000000004'),
  ('c2200000-0000-0000-0000-00000000000d', 'Carla Conta 2', null, null, 'a2200000-0000-0000-0000-000000000005');
update public.clients set birth_date = '1980-01-02', profession = 'Professora'
 where id = 'c2200000-0000-0000-0000-00000000000b';

-- Coisas da ficha repetida: marcação passada paga, crédito, consentimento, alerta e documento clínico.
insert into public.appointments (id, client_id, service_id, staff_id, starts_at, ends_at, price_cents, status,
                                 allow_outside_hours, allow_overlap) values
  ('a9220000-0000-0000-0000-000000000001', 'c2200000-0000-0000-0000-00000000000b',
   '5e220000-0000-0000-0000-000000000001', '52200000-0000-0000-0000-000000000003',
   date_trunc('hour', now()) - interval '20 days', date_trunc('hour', now()) - interval '20 days' + interval '1 hour',
   4000, 'completed', true, true);
insert into public.manual_payments (id, client_id, kind, amount_cents, method, appointment_id) values
  ('9a220000-0000-0000-0000-000000000001', 'c2200000-0000-0000-0000-00000000000b', 'appointment', 4000, 'cash',
   'a9220000-0000-0000-0000-000000000001');
insert into public.client_consents (client_id, purpose, granted, source) values
  ('c2200000-0000-0000-0000-00000000000b', 'marketing_email', true, 'reception');
insert into clinical.alerts (client_id, kind, text, created_by) values
  ('c2200000-0000-0000-0000-00000000000b', 'allergy', 'Látex', '52200000-0000-0000-0000-000000000003');
insert into clinical.documents (client_id, discipline_id, kind, title, body, created_by) values
  ('c2200000-0000-0000-0000-00000000000b', 'physio', 'report', 'Relatório', 'Texto do relatório de teste.', '52200000-0000-0000-0000-000000000003');

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

-- Fora da junção, as regras continuam: um pagamento não muda de cliente.
select throws_ok($$ update public.manual_payments set client_id = 'c2200000-0000-0000-0000-00000000000a'
                     where id = '9a220000-0000-0000-0000-000000000001' $$,
  null, null, 'sem junção, o pagamento não muda de ficha');

-- A receção não junta.
select pg_temp.act_as('a2200000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ select public.client_merge('c2200000-0000-0000-0000-00000000000a', 'c2200000-0000-0000-0000-00000000000b') $$,
  '42501', null, 'a receção não junta fichas');
select throws_ok($$ select public.client_merge_preview('c2200000-0000-0000-0000-00000000000a', 'c2200000-0000-0000-0000-00000000000b') $$,
  '42501', null, 'nem vê a pré-visualização');

-- O administrador.
reset role;
select pg_temp.act_as('a2200000-0000-0000-0000-000000000001');
set local role authenticated;
select is(public.client_merge_preview('c2200000-0000-0000-0000-00000000000a', 'c2200000-0000-0000-0000-00000000000b'),
  '{"counts": {"appointments": 1, "payments": 1, "packs": 0, "pilates": 0, "waitlist": 0, "messages": 1, "insurances": 0, "clinical": 2}, "conflict": null}'::jsonb,
  'pré-visualização: o que muda de ficha');
select is((public.client_merge_preview('c2200000-0000-0000-0000-00000000000c', 'c2200000-0000-0000-0000-00000000000d')) ->> 'conflict',
  'merge_two_accounts', 'duas contas da área de cliente: não');
select throws_ok($$ select public.client_merge('c2200000-0000-0000-0000-00000000000c', 'c2200000-0000-0000-0000-00000000000d') $$,
  '23514', null, 'recusa juntar duas contas');
select throws_ok($$ select public.client_merge('c2200000-0000-0000-0000-00000000000a', 'c2200000-0000-0000-0000-00000000000a') $$,
  '23514', null, 'não junta uma ficha consigo própria');

select lives_ok($$ select public.client_merge('c2200000-0000-0000-0000-00000000000a', 'c2200000-0000-0000-0000-00000000000b') $$,
  'junta as fichas');
reset role;

select is((select client_id from public.appointments where id = 'a9220000-0000-0000-0000-000000000001'),
  'c2200000-0000-0000-0000-00000000000a'::uuid, 'a marcação passou');
select is((select client_id from public.manual_payments where id = '9a220000-0000-0000-0000-000000000001'),
  'c2200000-0000-0000-0000-00000000000a'::uuid, 'o pagamento passou');
select is((select count(*)::int from public.client_consents where client_id = 'c2200000-0000-0000-0000-00000000000a'),
  1, 'o consentimento passou');
select is((select count(*)::int from clinical.alerts where client_id = 'c2200000-0000-0000-0000-00000000000a')
        + (select count(*)::int from clinical.documents where client_id = 'c2200000-0000-0000-0000-00000000000a'),
  2, 'a ficha clínica passou (alerta e documento emitido)');
select ok((select nif = '123456789' and birth_date = '1980-01-02' and profession = 'Professora'
                  and phone_e164 = '+351911111111' and phone_alt_e164 = '+351922222222'
                  and user_id = 'a2200000-0000-0000-0000-000000000003' and is_active
             from public.clients where id = 'c2200000-0000-0000-0000-00000000000a'),
  'campos vazios preenchidos, o outro telemóvel no alternativo e a conta da área de cliente');
select ok((select not is_active and merged_into = 'c2200000-0000-0000-0000-00000000000a' and user_id is null
             from public.clients where id = 'c2200000-0000-0000-0000-00000000000b'),
  'a repetida fica desativada e aponta para a que ficou');
select ok((select filled @> array['nif', 'birth_date', 'phone_alt_e164', 'user_id']
                  and moved ? 'public.appointments' and moved ? 'clinical.documents'
                  and merged_by = '52200000-0000-0000-0000-000000000001'
             from public.client_merges where merged_client_id = 'c2200000-0000-0000-0000-00000000000b'),
  'a junção fica registada (quem, o que mudou, o que se preencheu)');
select results_eq($$ select id from public.client_duplicates(p_nif => '123456789') $$,
  $$ values ('c2200000-0000-0000-0000-00000000000a'::uuid) $$,
  'fichas já juntas não aparecem como duplicadas (só a que ficou)');
select is(current_setting('rclinic.client_merge', true), '', 'a marca da junção desliga-se no fim');

-- Depois de juntar, as regras voltam: o documento emitido não muda.
select throws_ok($$ update clinical.documents set body = 'outro' where client_id = 'c2200000-0000-0000-0000-00000000000a' $$,
  null, null, 'documentos emitidos continuam fechados');
select pg_temp.act_as('a2200000-0000-0000-0000-000000000001');
set local role authenticated;
select throws_ok($$ select public.client_merge('c2200000-0000-0000-0000-00000000000a', 'c2200000-0000-0000-0000-00000000000b') $$,
  '23514', null, 'uma ficha já junta não se junta outra vez');
reset role;

-- Pilates em simultâneo (mensalidades sobrepostas): recusa.
insert into public.clients (id, full_name) values
  ('c2200000-0000-0000-0000-00000000000e', 'Eva Pilates'), ('c2200000-0000-0000-0000-00000000000f', 'Eva Pilates 2');
insert into public.pilates_plans (client_id, classes_per_week, monthly_price_cents, starts_on)
select x, 1, 4000, current_date from unnest(array['c2200000-0000-0000-0000-00000000000e',
                                                  'c2200000-0000-0000-0000-00000000000f']::uuid[]) x;
select is(private.client_merge_conflict('c2200000-0000-0000-0000-00000000000e', 'c2200000-0000-0000-0000-00000000000f'),
  'merge_pilates', 'mensalidades de Pilates ao mesmo tempo: resolver primeiro');
select ok(exists (select 1 from public.role_permissions where role_id = 'manager' and permission_code = 'clients.merge')
          and not exists (select 1 from public.role_permissions where role_id = 'reception' and permission_code = 'clients.merge'),
  'juntar: administrador e gerente');

select * from finish();
rollback;

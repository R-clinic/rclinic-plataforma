-- Inaptidão e pedido de sessões a partir da marcação: administrador e receção sempre,
-- quem acompanha, outros profissionais com motivo; assina quem o faz.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

insert into auth.users (id, email, email_confirmed_at) values
  ('a1850000-0000-0000-0000-00000000000a', 'fisio@doc.pt', now()),
  ('a1850000-0000-0000-0000-00000000000b', 'outro@doc.pt', now()),
  ('a1850000-0000-0000-0000-00000000000c', 'adm@doc.pt', now()),
  ('a1850000-0000-0000-0000-00000000000d', 'rec@doc.pt', now()),
  ('a1850000-0000-0000-0000-00000000000e', 'pil@doc.pt', now());
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id, professional_id) values
  ('51850000-0000-0000-0000-00000000000a', 'a1850000-0000-0000-0000-00000000000a', 'Fisio Doc', 'FisioDoc', 'fisio@doc.pt', 'clinician', 'C-55555'),
  ('51850000-0000-0000-0000-00000000000b', 'a1850000-0000-0000-0000-00000000000b', 'Outro Doc', 'OutroDoc', 'outro@doc.pt', 'clinician', null),
  ('51850000-0000-0000-0000-00000000000c', 'a1850000-0000-0000-0000-00000000000c', 'Adm Doc', 'AdmDoc', 'adm@doc.pt', 'admin', null),
  ('51850000-0000-0000-0000-00000000000d', 'a1850000-0000-0000-0000-00000000000d', 'Rec Doc', 'RecDoc', 'rec@doc.pt', 'reception_basic', null),
  ('51850000-0000-0000-0000-00000000000e', 'a1850000-0000-0000-0000-00000000000e', 'Pil Doc', 'PilDoc', 'pil@doc.pt', 'pilates_instructor', null);
insert into public.staff_disciplines (staff_id, discipline_id) values
  ('51850000-0000-0000-0000-00000000000a', 'physio'),
  ('51850000-0000-0000-0000-00000000000b', 'physio');
insert into public.services (id, discipline_id, name, duration_min) values
  ('5e185000-0000-0000-0000-000000000001', 'physio', 'Fisio Doc', 45),
  ('5e185000-0000-0000-0000-000000000002', 'nutrition', 'Osteo Doc', 45);
insert into public.staff_services (staff_id, service_id) values
  ('51850000-0000-0000-0000-00000000000a', '5e185000-0000-0000-0000-000000000001'),
  ('51850000-0000-0000-0000-00000000000a', '5e185000-0000-0000-0000-000000000002')
on conflict do nothing;
insert into public.clients (id, full_name) values
  ('c1850000-0000-0000-0000-000000000001', 'Utente Doc');
insert into public.appointments (id, client_id, service_id, staff_id, starts_at, ends_at, allow_outside_hours, allow_overlap)
values ('ab185000-0000-0000-0000-000000000001', 'c1850000-0000-0000-0000-000000000001',
        '5e185000-0000-0000-0000-000000000001', '51850000-0000-0000-0000-00000000000a',
        now() + interval '3 days', now() + interval '3 days 45 minutes', true, true),
       ('ab185000-0000-0000-0000-000000000002', 'c1850000-0000-0000-0000-000000000001',
        '5e185000-0000-0000-0000-000000000002', '51850000-0000-0000-0000-00000000000a',
        now() + interval '4 days', now() + interval '4 days 45 minutes', true, true);

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;
create temp table ids (k text primary key, v uuid);
grant all on ids to authenticated;

-- ---------------------------------------------------------------- Receção (só agenda e clientes)
select pg_temp.act_as('a1850000-0000-0000-0000-00000000000d');
set local role authenticated;
select is(public.appointment_document_access('ab185000-0000-0000-0000-000000000001') ->> 'permission', 'true',
  'a receção tem a permissão de emitir');
insert into ids values ('rec', public.appointment_document_create('ab185000-0000-0000-0000-000000000001',
  'unfitness', 'Declaração de inaptidão temporária', 'Declaro que o utente está inapto.',
  current_date, current_date + 13));
select is(public.clinical_document_get((select v from ids where k = 'rec')) ->> 'author', 'Rec Doc',
  'assina quem o faz');
select is(public.clinical_document_get((select v from ids where k = 'rec')) ->> 'author_in_discipline', 'false',
  'a receção não é da especialidade (a impressão não a mostra ao lado do nome)');
select throws_ok($$ select public.clinical_record('c1850000-0000-0000-0000-000000000001') $$, '42501', null,
  'a receção continua sem ver a ficha clínica');
select throws_ok($$ select public.appointment_document_create('ab185000-0000-0000-0000-000000000002',
  'session_request', 'Pedido de sessões', 'Peço 20 sessões de fisioterapia.', null, null) $$,
  '23514', null, 'pedido de sessões só em marcações de Fisioterapia');
insert into ids values ('req', public.appointment_document_create('ab185000-0000-0000-0000-000000000001',
  'session_request', 'Pedido de sessões de fisioterapia', 'Peço 20 sessões de fisioterapia.', null, null));
select ok((select v from ids where k = 'req') is not null, 'a receção emite o pedido de sessões');
select throws_ok($$ select public.appointment_document_create('ab185000-0000-0000-0000-000000000001',
  'report', 'Relatório', 'Um relatório clínico qualquer.', null, null) $$,
  '23514', null, 'relatórios não se emitem pela marcação');
reset role;

-- ---------------------------------------------------------------- Administrador (não acompanha)
select pg_temp.act_as('a1850000-0000-0000-0000-00000000000c');
set local role authenticated;
select is(public.appointment_document_access('ab185000-0000-0000-0000-000000000001') ->> 'follows', 'false',
  'o administrador não acompanha este utente');
insert into ids values ('adm', public.appointment_document_create('ab185000-0000-0000-0000-000000000002',
  'unfitness', 'Declaração de inaptidão temporária', 'Declaro que o utente está inapto.',
  current_date, current_date));
select is((public.clinical_document_get((select v from ids where k = 'adm')) ->> 'discipline'),
  (select name from public.disciplines where id = 'nutrition'), 'leva a especialidade da marcação');
reset role;

-- ---------------------------------------------------------------- Outro profissional: só com motivo
select pg_temp.act_as('a1850000-0000-0000-0000-00000000000b');
set local role authenticated;
select throws_ok($$ select public.appointment_document_create('ab185000-0000-0000-0000-000000000001',
  'unfitness', 'Declaração de inaptidão temporária', 'Declaro que o utente está inapto.',
  current_date, current_date) $$, '42501', null, 'sem motivo não emite');
insert into ids values ('out', public.appointment_document_create('ab185000-0000-0000-0000-000000000001',
  'unfitness', 'Declaração de inaptidão temporária', 'Declaro que o utente está inapto.',
  current_date, current_date, 'Substituição da colega hoje'));
select ok((select v from ids where k = 'out') is not null, 'com motivo emite');
select throws_ok($$ select public.clinical_document_get((select v from ids where k = 'rec')) $$, '42501', null,
  'não abre documentos feitos por outros');
reset role;
select is((select access_basis || ':' || access_reason from clinical.documents where id = (select v from ids where k = 'out')),
  'reason:Substituição da colega hoje', 'o motivo fica guardado');
select is((select access_basis from clinical.documents where id = (select v from ids where k = 'rec')),
  'permission', 'a receção fica registada como permissão');
select is((select created_by from clinical.documents where id = (select v from ids where k = 'rec')),
  '51850000-0000-0000-0000-00000000000d'::uuid, 'fica registado quem o fez');

-- ---------------------------------------------------------------- Quem acompanha
select pg_temp.act_as('a1850000-0000-0000-0000-00000000000a');
set local role authenticated;
insert into ids values ('fis', public.appointment_document_create('ab185000-0000-0000-0000-000000000001',
  'unfitness', 'Declaração de inaptidão temporária', 'Declaro que o utente está inapto.',
  current_date, current_date));
select ok(public.clinical_document_get((select v from ids where k = 'rec')) is not null,
  'o profissional que acompanha vê o documento que a receção fez');
select is(public.clinical_document_get((select v from ids where k = 'fis')) ->> 'author_in_discipline', 'true',
  'o fisioterapeuta assina como fisioterapeuta');
reset role;
select is((select access_basis from clinical.documents where id = (select v from ids where k = 'fis')),
  'follows', 'quem acompanha não precisa de motivo');

-- ---------------------------------------------------------------- Instrutor sem permissões
select pg_temp.act_as('a1850000-0000-0000-0000-00000000000e');
set local role authenticated;
select throws_ok($$ select public.appointment_document_create('ab185000-0000-0000-0000-000000000001',
  'unfitness', 'Declaração de inaptidão temporária', 'Declaro que o utente está inapto.',
  current_date, current_date, 'motivo qualquer') $$, '42501', null, 'sem fichas clínicas nem permissão: não emite');
reset role;

select * from finish();
rollback;

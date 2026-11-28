-- Avaliação inicial estruturada: um registo só com diagnóstico/plano é válido;
-- um registo sem nada continua a ser recusado.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

insert into auth.users (id, email) values ('a1450000-0000-0000-0000-00000000000a', 'fisio@est.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('51450000-0000-0000-0000-00000000000a', 'a1450000-0000-0000-0000-00000000000a', 'Fisio Est', 'FisioEst', 'fisio@est.pt', 'clinician');
insert into public.staff_disciplines (staff_id, discipline_id) values ('51450000-0000-0000-0000-00000000000a', 'physio');
insert into public.services (id, discipline_id, name, duration_min) values
  ('5e145000-0000-0000-0000-000000000001', 'physio', 'Fisio Est', 45);
insert into public.staff_services (staff_id, service_id) values
  ('51450000-0000-0000-0000-00000000000a', '5e145000-0000-0000-0000-000000000001');
insert into public.clients (id, full_name) values ('c1450000-0000-0000-0000-000000000001', 'Utente Est');
insert into public.appointments (client_id, service_id, staff_id, starts_at, ends_at, allow_outside_hours, allow_overlap)
values ('c1450000-0000-0000-0000-000000000001', '5e145000-0000-0000-0000-000000000001',
        '51450000-0000-0000-0000-00000000000a', now(), now() + interval '45 minutes', true, true);

select set_config('request.jwt.claims',
  json_build_object('sub', 'a1450000-0000-0000-0000-00000000000a', 'role', 'authenticated', 'aal', 'aal1')::text, true);
set local role authenticated;
select lives_ok($$ select public.clinical_save_entry(null, 'c1450000-0000-0000-0000-000000000001', null, 'physio',
  'reassessment', null, null, '{"clinical":{"diagnosis_primary":"Lombalgia crónica"}}', '', null, '[]') $$,
  'reavaliação só com diagnóstico é válida');
select lives_ok($$ select public.clinical_save_entry(null, 'c1450000-0000-0000-0000-000000000001', null, 'physio',
  'assessment', null, null, '{"anamnesis":{"answers":{"queixa":"Dor"}}}', '', null, '[]') $$,
  'avaliação inicial só com anamnese é válida');
select throws_ok($$ select public.clinical_save_entry(null, 'c1450000-0000-0000-0000-000000000001', null, 'physio',
  'reassessment', null, null, '{"clinical":{}}', '', null, '[]') $$, '23514', null,
  'sem nada continua vazio');
reset role;

select * from finish();
rollback;

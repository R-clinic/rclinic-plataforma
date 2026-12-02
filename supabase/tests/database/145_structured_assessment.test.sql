-- Avaliação inicial estruturada: um registo só com diagnóstico/plano é válido;
-- um registo sem nada continua a ser recusado.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email) values ('a1450000-0000-0000-0000-00000000000a', 'fisio@est.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('51450000-0000-0000-0000-00000000000a', 'a1450000-0000-0000-0000-00000000000a', 'Fisio Est', 'FisioEst', 'fisio@est.pt', 'clinician');
insert into public.staff_disciplines (staff_id, discipline_id) values ('51450000-0000-0000-0000-00000000000a', 'physio');
insert into public.services (id, discipline_id, name, duration_min) values
  ('5e145000-0000-0000-0000-000000000001', 'physio', 'Fisio Est', 45);
insert into public.staff_services (staff_id, service_id) values
  ('51450000-0000-0000-0000-00000000000a', '5e145000-0000-0000-0000-000000000001')
on conflict do nothing;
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

-- Acompanhamento: terminar pede motivo; reabrir fica no histórico.
create temp table ep as select public.clinical_open_episode('c1450000-0000-0000-0000-000000000001', 'physio', 'Lombalgia') as id;
select throws_ok($$ select public.clinical_close_episode((select id from ep), null, null) $$, '23514', null,
  'terminar pede o motivo');
select lives_ok($$ select public.clinical_close_episode((select id from ep), 'self_discontinued', 'Deixou de responder') $$,
  'terminar por vontade própria');
select is((select e ->> 'close_reason' from jsonb_array_elements(
             public.clinical_record('c1450000-0000-0000-0000-000000000001') -> 'episodes') e
            where e ->> 'title' = 'Lombalgia'), 'self_discontinued', 'a ficha mostra o motivo');
select lives_ok($$ select public.clinical_reopen_episode((select id from ep)) $$, 'reabrir (mesmo problema)');
select is((select jsonb_array_length(e -> 'events') from jsonb_array_elements(
             public.clinical_record('c1450000-0000-0000-0000-000000000001') -> 'episodes') e
            where e ->> 'title' = 'Lombalgia'), 2, 'histórico: terminado e reaberto');
reset role;
select ok((select carry from (select (f ->> 'carry')::boolean as carry
             from public.clinical_templates t, jsonb_array_elements(t.fields) f
            where t.name = 'Anamnese — Fisioterapia' and f ->> 'id' = 'medicacao') x),
  'a medicação passa para a anamnese seguinte');

select * from finish();
rollback;

-- Ficha clínica 6B: anexos, consentimentos, questionário do portal e documentos.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

insert into auth.users (id, email, email_confirmed_at) values
  ('a1350000-0000-0000-0000-00000000000a', 'fisio@6b.pt', now()),
  ('a1350000-0000-0000-0000-00000000000b', 'outro@6b.pt', now()),
  ('a1350000-0000-0000-0000-00000000000d', 'rec@6b.pt', now()),
  ('a1350000-0000-0000-0000-00000000000f', 'utente@6b.pt', now());
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id, professional_id) values
  ('51350000-0000-0000-0000-00000000000a', 'a1350000-0000-0000-0000-00000000000a', 'Fisio Seis B', 'Fisio6B', 'fisio@6b.pt', 'clinician', 'C-12345'),
  ('51350000-0000-0000-0000-00000000000b', 'a1350000-0000-0000-0000-00000000000b', 'Outro Seis B', 'Outro6B', 'outro@6b.pt', 'clinician', null),
  ('51350000-0000-0000-0000-00000000000d', 'a1350000-0000-0000-0000-00000000000d', 'Rec Seis B', 'Rec6B', 'rec@6b.pt', 'reception', null);
insert into public.staff_disciplines (staff_id, discipline_id) values
  ('51350000-0000-0000-0000-00000000000a', 'physio'),
  ('51350000-0000-0000-0000-00000000000b', 'physio');
insert into public.services (id, discipline_id, name, duration_min) values
  ('5e135000-0000-0000-0000-000000000001', 'physio', 'Fisio 6B', 45);
insert into public.staff_services (staff_id, service_id) values
  ('51350000-0000-0000-0000-00000000000a', '5e135000-0000-0000-0000-000000000001')
on conflict do nothing;
insert into public.clients (id, full_name, user_id) values
  ('c1350000-0000-0000-0000-000000000001', 'Utente Seis B', 'a1350000-0000-0000-0000-00000000000f');
insert into public.appointments (id, client_id, service_id, staff_id, starts_at, ends_at, allow_outside_hours, allow_overlap)
values ('ab135000-0000-0000-0000-000000000001', 'c1350000-0000-0000-0000-000000000001',
        '5e135000-0000-0000-0000-000000000001', '51350000-0000-0000-0000-00000000000a',
        now() + interval '3 days', now() + interval '3 days 45 minutes', true, true);

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;
create temp table ids (k text primary key, v uuid);
grant all on ids to authenticated;
-- 150 bytes "PNG" de assinatura (o conteúdo não importa aqui).
create temp table sig as select encode(convert_to(repeat('x', 150), 'UTF8'), 'base64') as b64;
grant select on sig to authenticated;

-- ---------------------------------------------------------------- Anexos
select pg_temp.act_as('a1350000-0000-0000-0000-00000000000a');
set local role authenticated;
insert into ids values ('att', public.clinical_attachment_add('c1350000-0000-0000-0000-000000000001', null, 'physio',
  'Ressonância lombar', 'rm.pdf', 'application/pdf', encode(convert_to('%PDF-1.4 teste', 'UTF8'), 'base64')));
select is((select filename from public.clinical_attachment_get((select v from ids where k = 'att'))), 'rm.pdf',
  'quem acompanha abre o anexo');
select is((select jsonb_array_length(public.clinical_extras('c1350000-0000-0000-0000-000000000001') -> 'attachments')),
  1, 'o anexo aparece na ficha');
reset role;
select pg_temp.act_as('a1350000-0000-0000-0000-00000000000b');
set local role authenticated;
select throws_ok($$ select * from public.clinical_attachment_get((select v from ids where k = 'att')) $$,
  '42501', null, 'quem não acompanha não abre o anexo');
select throws_ok($$ select public.clinical_attachment_add('c1350000-0000-0000-0000-000000000001', null, 'physio',
  'X', 'x.pdf', 'application/pdf', 'eA==') $$, '42501', null, 'nem acrescenta');
reset role;

-- ---------------------------------------------------------------- Documentos
select pg_temp.act_as('a1350000-0000-0000-0000-00000000000a');
set local role authenticated;
select throws_ok($$ select public.clinical_document_create('c1350000-0000-0000-0000-000000000001', null, 'physio',
  'unfitness', 'Declaração', 'Texto da declaração', null, null) $$, '23514', null,
  'a declaração de inaptidão precisa do período');
insert into ids values ('doc', public.clinical_document_create('c1350000-0000-0000-0000-000000000001', null, 'physio',
  'unfitness', 'Declaração de inaptidão temporária', 'Recomenda-se suspender o desporto.', current_date, current_date + 14));
select is((public.clinical_document_get((select v from ids where k = 'doc')) ->> 'author_professional_id'),
  'C-12345', 'o documento traz a cédula do profissional');
select is((public.clinical_document_get(public.clinical_document_create('c1350000-0000-0000-0000-000000000001',
  null, 'physio', 'session_request', 'Pedido de sessões de fisioterapia',
  'Peço 20 sessões. 2380 - Treino em Atividade de Vida Diária', null, null)) ->> 'kind'),
  'session_request', 'o pedido de sessões emite-se na fisioterapia');
select throws_ok($$ select public.clinical_document_create('c1350000-0000-0000-0000-000000000001', null, 'physio',
  'outro', 'Outro documento', 'Texto qualquer aqui', null, null) $$, '23514', null,
  'só os tipos de documento conhecidos');
reset role;
select throws_ok($$ update clinical.documents set body = 'mudado' $$, '42501', null,
  'um documento emitido não se altera');
select pg_temp.act_as('a1350000-0000-0000-0000-00000000000d');
set local role authenticated;
select throws_ok($$ select public.clinical_document_get((select v from ids where k = 'doc')) $$, '42501', null,
  'a receção não abre documentos clínicos');
reset role;

-- ---------------------------------------------------------------- Consentimentos
insert into ids select 'tpl', id from public.consent_templates limit 1;
select pg_temp.act_as('a1350000-0000-0000-0000-00000000000d');
set local role authenticated;
insert into ids values ('cons', public.consent_sign('c1350000-0000-0000-0000-000000000001', (select v from ids where k = 'tpl'),
  'Utente Seis B', 'self', (select b64 from sig)));
select is((select count(*)::int from public.consents_list('c1350000-0000-0000-0000-000000000001')), 1,
  'a receção recolhe a assinatura e vê-a na lista');
reset role;
select pg_temp.act_as('a1350000-0000-0000-0000-00000000000b');
set local role authenticated;
select throws_ok($$ select public.consent_sign('c1350000-0000-0000-0000-000000000001', (select v from ids where k = 'tpl'),
  'Alguém', 'self', (select b64 from sig)) $$, '42501', null,
  'quem não gere clientes nem acompanha não recolhe');
select ok((public.consent_get((select v from ids where k = 'cons')) ->> 'signature_base64') is not null,
  'quem vê fichas de clientes abre o consentimento assinado');
reset role;
-- Mudar o texto cria nova versão; o assinado guarda o texto original.
update public.consent_templates set body = body || ' (revisto)' where id = (select v from ids where k = 'tpl');
select is((select version from public.consent_templates where id = (select v from ids where k = 'tpl')), 2,
  'texto mudado = versão 2');
select is((select version from clinical.consents where id = (select v from ids where k = 'cons')), 1,
  'o consentimento assinado fica na versão 1');
select pg_temp.act_as('a1350000-0000-0000-0000-00000000000d');
set local role authenticated;
select throws_ok($$ select public.consent_revoke((select v from ids where k = 'cons'), '') $$, '23514', null,
  'revogar pede motivo');
select lives_ok($$ select public.consent_revoke((select v from ids where k = 'cons'), 'Pedido do utente') $$,
  'revogar com motivo');
reset role;

-- ---------------------------------------------------------------- Questionário (portal)
select pg_temp.act_as('a1350000-0000-0000-0000-00000000000f');
set local role authenticated;
select is((select count(*)::int from public.portal_questionnaires()), 1,
  'o utente vê o questionário da próxima consulta');
select lives_ok($$ select public.portal_questionnaire_submit('ab135000-0000-0000-0000-000000000001',
  '{"motivo":"Dor no ombro","intruso":"x"}') $$, 'o utente responde');
reset role;
select is((select answers from clinical.questionnaires
            where appointment_id = 'ab135000-0000-0000-0000-000000000001'),
  '{"motivo":"Dor no ombro"}'::jsonb, 'só ficam respostas a perguntas do modelo');
insert into ids select 'q', id from clinical.questionnaires
 where appointment_id = 'ab135000-0000-0000-0000-000000000001';

select pg_temp.act_as('a1350000-0000-0000-0000-00000000000a');
set local role authenticated;
select is((select jsonb_array_length(public.clinical_extras('c1350000-0000-0000-0000-000000000001') -> 'questionnaires')),
  1, 'o profissional vê o questionário na ficha');
select lives_ok($$ select public.clinical_questionnaire_review((select v from ids where k = 'q'), null) $$,
  'passa para a ficha como anamnese');
reset role;
select is((select count(*)::int from clinical.entries
            where client_id = 'c1350000-0000-0000-0000-000000000001' and kind = 'anamnesis'), 1,
  'a anamnese ficou na ficha');
select pg_temp.act_as('a1350000-0000-0000-0000-00000000000f');
set local role authenticated;
select throws_ok($$ select public.portal_questionnaire_submit('ab135000-0000-0000-0000-000000000001', '{}') $$,
  '23514', null, 'depois de revisto o utente já não muda');
reset role;

select * from finish();
rollback;

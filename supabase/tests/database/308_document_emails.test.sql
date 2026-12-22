-- Declarações por email: só quem vê o documento, só com «Chegou»/«Concluída» (presença),
-- só para o email da ficha; o email do cliente só o servidor o lê; fica registado.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, email, email_confirmed_at) values
  ('a3080000-0000-0000-0000-00000000000a', 'fisio@dmail.pt', now()),
  ('a3080000-0000-0000-0000-00000000000b', 'outro@dmail.pt', now()),
  ('a3080000-0000-0000-0000-00000000000d', 'rec@dmail.pt', now());
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('53080000-0000-0000-0000-00000000000a', 'a3080000-0000-0000-0000-00000000000a', 'Fisio Dmail', 'FisioDm', 'fisio@dmail.pt', 'clinician'),
  ('53080000-0000-0000-0000-00000000000b', 'a3080000-0000-0000-0000-00000000000b', 'Outro Dmail', 'OutroDm', 'outro@dmail.pt', 'clinician'),
  ('53080000-0000-0000-0000-00000000000d', 'a3080000-0000-0000-0000-00000000000d', 'Rec Dmail', 'RecDm', 'rec@dmail.pt', 'reception_basic');
insert into public.staff_disciplines (staff_id, discipline_id) values
  ('53080000-0000-0000-0000-00000000000a', 'physio'),
  ('53080000-0000-0000-0000-00000000000b', 'physio');
insert into public.services (id, discipline_id, name, duration_min) values
  ('5e308000-0000-0000-0000-000000000001', 'physio', 'Fisio Dmail', 45);
insert into public.staff_services (staff_id, service_id) values
  ('53080000-0000-0000-0000-00000000000a', '5e308000-0000-0000-0000-000000000001')
on conflict do nothing;
insert into public.clients (id, full_name, email) values
  ('c3080000-0000-0000-0000-000000000001', 'Utente Dmail', 'utente@dmail.pt'),
  ('c3080000-0000-0000-0000-000000000002', 'Sem Email', null);
insert into public.appointments (id, client_id, service_id, staff_id, starts_at, ends_at, status,
                                 allow_outside_hours, allow_overlap)
values ('ab308000-0000-0000-0000-000000000001', 'c3080000-0000-0000-0000-000000000001',
        '5e308000-0000-0000-0000-000000000001', '53080000-0000-0000-0000-00000000000a',
        now() - interval '2 hours', now() - interval '75 minutes', 'arrived', true, true),
       ('ab308000-0000-0000-0000-000000000002', 'c3080000-0000-0000-0000-000000000001',
        '5e308000-0000-0000-0000-000000000001', '53080000-0000-0000-0000-00000000000a',
        now() + interval '3 days', now() + interval '3 days 45 minutes', 'confirmed', true, true),
       ('ab308000-0000-0000-0000-000000000003', 'c3080000-0000-0000-0000-000000000002',
        '5e308000-0000-0000-0000-000000000001', '53080000-0000-0000-0000-00000000000a',
        now() - interval '5 hours', now() - interval '255 minutes', 'completed', true, true);

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;
create temp table ids (k text primary key, v uuid);
grant all on ids to authenticated, service_role;

-- ---------------------------------------------------------------- Receção: presença
select pg_temp.act_as('a3080000-0000-0000-0000-00000000000d');
set local role authenticated;
insert into ids values ('p', public.document_email_start('presence', 'ab308000-0000-0000-0000-000000000001', null,
  now() - interval '2 hours', now() - interval '1 hour', true, false));
select ok((select v from ids where k = 'p') is not null, 'a receção envia a declaração de presença');
select is((select count(*)::int from public.document_emails_list('ab308000-0000-0000-0000-000000000001', null)), 1,
  'o envio aparece na lista da marcação');
select is((select sent_by from public.document_emails_list('ab308000-0000-0000-0000-000000000001', null)), 'Rec Dmail',
  'diz quem enviou');
select throws_ok($$ select public.document_email_start('presence', 'ab308000-0000-0000-0000-000000000002', null,
  now(), now() + interval '1 hour') $$, '23514', null, 'presença só com «Chegou»/«Concluída»');
select throws_ok($$ select public.document_email_start('presence', 'ab308000-0000-0000-0000-000000000001', null,
  now(), now() - interval '1 hour') $$, '23514', null, 'a hora de fim tem de ser depois da de início');
select throws_ok($$ select public.document_email_start('presence', 'ab308000-0000-0000-0000-000000000003', null,
  now() - interval '5 hours', now() - interval '4 hours') $$, '23514', null, 'sem email na ficha não se envia');
select throws_ok($$ select public.document_email_target((select v from ids where k = 'p')) $$, '42501', null,
  'a equipa não lê o email do cliente por aqui');
select throws_ok($$ select public.document_email_mark((select v from ids where k = 'p'), 'sent', null) $$, '42501', null,
  'a equipa não marca o envio');
select is_empty($$ select * from public.document_emails $$, 'a tabela não se lê diretamente (RLS sem políticas)');
-- A receção emite um pedido de sessões e envia-o.
insert into ids values ('doc', public.appointment_document_create('ab308000-0000-0000-0000-000000000001',
  'session_request', 'Pedido de sessões de fisioterapia', 'Peço 20 sessões de fisioterapia.', null, null));
insert into ids values ('d', public.document_email_start('clinical', null, (select v from ids where k = 'doc')));
select ok((select v from ids where k = 'd') is not null, 'quem emitiu o documento envia-o');
reset role;

-- ---------------------------------------------------------------- Outro profissional (não vê a marcação nem o documento)
select pg_temp.act_as('a3080000-0000-0000-0000-00000000000b');
set local role authenticated;
select throws_ok($$ select public.document_email_start('presence', 'ab308000-0000-0000-0000-000000000001', null,
  now() - interval '2 hours', now() - interval '1 hour') $$, 'P0002', null,
  'quem só vê a própria agenda não envia declarações de outras marcações');
select throws_ok($$ select public.document_email_start('clinical', null, (select v from ids where k = 'doc')) $$,
  '42501', null, 'quem não vê o documento não o envia');
select is_empty($$ select * from public.document_emails_list('ab308000-0000-0000-0000-000000000001', null) $$,
  'nem vê a lista de envios');
reset role;

-- ---------------------------------------------------------------- O servidor (service_role)
set local role service_role;
select is(public.document_email_target((select v from ids where k = 'p')) ->> 'email', 'utente@dmail.pt',
  'o servidor lê o email da ficha');
select public.document_email_mark((select v from ids where k = 'p'), 'test', null);
select public.document_email_mark((select v from ids where k = 'p'), 'failed', 'outra vez');
reset role;
select is((select status from public.document_emails where id = (select v from ids where k = 'p')), 'test',
  'o estado só se marca uma vez');
select is((select companion from public.document_emails where id = (select v from ids where k = 'p')), true,
  'guarda só que tinha acompanhante (não o nome)');
select ok(not has_function_privilege('anon', 'public.document_email_start(text,uuid,uuid,timestamptz,timestamptz,boolean,boolean)', 'execute'),
  'visitantes não enviam');

select * from finish();
rollback;

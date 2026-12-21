-- Inquérito de satisfação: quem recebe (1.ª consulta; mais de 3 semanas sem vir e sem nada
-- marcado), só com autorização, nunca Psicologia; link sem sessão; resultados sem nomes.
begin;
create extension if not exists pgtap with schema extensions;
select plan(37);

insert into auth.users (id, email) values
  ('a2940000-0000-0000-0000-000000000001', 'admin@inq.pt'),
  ('a2940000-0000-0000-0000-000000000002', 'pro@inq.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('52940000-0000-0000-0000-000000000001', 'a2940000-0000-0000-0000-000000000001', 'Admin Inq', 'AdmI', 'admin@inq.pt', 'admin'),
  ('52940000-0000-0000-0000-000000000002', 'a2940000-0000-0000-0000-000000000002', 'Pro Inq', 'ProI', 'pro@inq.pt', 'clinician');
insert into public.services (id, discipline_id, name, duration_min, price_cents) values
  ('5e294000-0000-0000-0000-000000000001', 'physio', 'Fisio Inq', 60, 3000),
  ('5e294000-0000-0000-0000-000000000002', 'psychology', 'Psico Inq', 60, 3000);
insert into public.staff_services (staff_id, service_id) values
  ('52940000-0000-0000-0000-000000000002', '5e294000-0000-0000-0000-000000000001'),
  ('52940000-0000-0000-0000-000000000002', '5e294000-0000-0000-0000-000000000002');

-- A: 1.ª consulta ontem.            B: igual, mas sem autorização.
-- C: 2.ª consulta ontem (não é a 1.ª nem está parado).
-- D: última consulta há 22 dias, nada marcado.   E: igual, mas com marcação futura.
-- F: 1.ª consulta ontem, de Psicologia.          G: última consulta há 60 dias.
insert into public.clients (id, full_name, email) values
  ('c2940000-0000-0000-0000-00000000000a', 'Ana Inq', 'a@inq.pt'),
  ('c2940000-0000-0000-0000-00000000000b', 'Bia Inq', 'b@inq.pt'),
  ('c2940000-0000-0000-0000-00000000000c', 'Caio Inq', 'c@inq.pt'),
  ('c2940000-0000-0000-0000-00000000000d', 'Duda Inq', 'd@inq.pt'),
  ('c2940000-0000-0000-0000-00000000000e', 'Edu Inq', 'e@inq.pt'),
  ('c2940000-0000-0000-0000-00000000000f', 'Fred Inq', 'f@inq.pt'),
  ('c2940000-0000-0000-0000-000000000010', 'Gil Inq', 'g@inq.pt');
insert into public.client_consents (client_id, purpose, granted, source)
select id, 'surveys', true, 'reception' from public.clients
 where id::text like 'c2940000%' and id <> 'c2940000-0000-0000-0000-00000000000b';

create function pg_temp.appt(p_client text, p_days int, p_status text, p_svc int default 1)
returns void language sql as $$
  insert into public.appointments (client_id, service_id, staff_id, starts_at, ends_at, price_cents,
                                   status, source, allow_outside_hours, allow_overlap)
  values (('c2940000-0000-0000-0000-' || p_client)::uuid,
          ('5e294000-0000-0000-0000-00000000000' || p_svc)::uuid,
          '52940000-0000-0000-0000-000000000002',
          date_trunc('day', now()) + make_interval(days => p_days, hours => 11),
          date_trunc('day', now()) + make_interval(days => p_days, hours => 12),
          3000, p_status::public.appointment_status, 'staff', true, true);
$$;
create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;
create function pg_temp.surveys_for(p_client text)
returns int language sql as $$
  select count(*)::int from public.survey_responses
   where client_id = ('c2940000-0000-0000-0000-' || p_client)::uuid;
$$;

select pg_temp.appt('00000000000a', -1, 'completed');
select pg_temp.appt('00000000000b', -1, 'completed');
select pg_temp.appt('00000000000c', -30, 'completed');
select pg_temp.appt('00000000000c', -1, 'arrived');
select pg_temp.appt('00000000000d', -22, 'completed');
select pg_temp.appt('00000000000e', -22, 'completed');
select pg_temp.appt('00000000000e', 5, 'confirmed');
select pg_temp.appt('00000000000f', -1, 'completed', 2);
select pg_temp.appt('000000000010', -60, 'completed');

-- 1. Desligado por omissão -------------------------------------------------------------------
select is(private.enqueue_surveys(now()), 0, 'desligado por omissão: nada sai');

-- 2. Quem recebe -----------------------------------------------------------------------------
update public.message_settings set survey_enabled = true;
select is(private.enqueue_surveys(now()), 2, 'ligado: dois inquéritos (A e D)');
select is(pg_temp.surveys_for('00000000000a'), 1, '1.ª consulta ontem → recebe');
select is(pg_temp.surveys_for('00000000000b'), 0, 'sem autorização → não recebe');
select is(pg_temp.surveys_for('00000000000c'), 0, 'não é a 1.ª consulta e não está parado → não recebe');
select is(pg_temp.surveys_for('00000000000d'), 1, 'há 22 dias sem vir e sem nada marcado → recebe');
select is(pg_temp.surveys_for('00000000000e'), 0, 'com marcação futura → não recebe');
select is(pg_temp.surveys_for('00000000000f'), 0, 'Psicologia → nunca');
select is(pg_temp.surveys_for('000000000010'), 0, 'parado há muito tempo → não recebe (só perto das 3 semanas)');
select is(private.enqueue_surveys(now()), 0, 'repetir não manda outra vez');
select ok((select bool_and(channel = 'email' and reply_code is not null and unsub_code is not null)
             from public.message_outbox where kind = 'survey'
              and client_id::text like 'c2940000%'),
  'só email, com link do inquérito e «deixar de receber»');

-- 3. Link do inquérito (sem sessão) ------------------------------------------------------------
update public.message_outbox set status = 'sent', sent_at = now()
 where kind = 'survey' and client_id = 'c2940000-0000-0000-0000-00000000000a';
create temp table code as
  select reply_code, unsub_code from public.message_outbox
   where kind = 'survey' and client_id = 'c2940000-0000-0000-0000-00000000000a';
create temp table q as
  select id, kind, is_core from public.survey_questions;
grant select on code, q to anon;
create function pg_temp.ans(p_core jsonb, p_stars jsonb, p_text jsonb)
returns jsonb language sql as $$
  select jsonb_strip_nulls(jsonb_build_object(
    (select id::text from q where is_core), p_core,
    (select id::text from q where kind = 'stars' order by id limit 1), p_stars,
    (select id::text from q where kind = 'text' limit 1), p_text));
$$;
grant execute on function pg_temp.ans(jsonb, jsonb, jsonb) to anon;
set local role anon;
select is((select state from public.survey_info((select reply_code from code))), 'open', 'link aberto');
select is((select jsonb_array_length(questions) from public.survey_info((select reply_code from code))), 9,
  'mostra as 9 perguntas propostas');
select is((select questions -> 0 ->> 'kind' from public.survey_info((select reply_code from code))), 'nps',
  'a pergunta de 0 a 10 vem primeiro');
select is(public.survey_answer((select reply_code from code), pg_temp.ans('11', null, null)), 'invalid',
  'nota fora de 0–10 recusada');
select is(public.survey_answer((select reply_code from code), pg_temp.ans(null, '4', null)), 'invalid',
  'sem a pergunta principal → recusado');
select is(public.survey_answer((select reply_code from code), pg_temp.ans('9', '6', null)), 'invalid',
  'estrelas fora de 1–5 recusadas');
select is(public.survey_answer((select reply_code from code), pg_temp.ans('9', '4', '"  Muito simpáticos  "')),
  'answered', 'responde');
select is(public.survey_answer((select reply_code from code), pg_temp.ans('2', null, null)), 'answered',
  'só se responde uma vez');
reset role;
select results_eq(
  $$ select score::int, jsonb_array_length(answers),
            (select e ->> 'value' from jsonb_array_elements(answers) e where e ->> 'kind' = 'text'),
            staff_id
       from public.survey_responses where client_id = 'c2940000-0000-0000-0000-00000000000a' $$,
  $$ values (9, 9, 'Muito simpáticos', '52940000-0000-0000-0000-000000000002'::uuid) $$,
  'guarda a 1.ª resposta, a cópia das perguntas e o profissional');

-- 4. Resultados: só quem vê relatórios; por profissional só o administrador e só com ≥ 5 ---------
select pg_temp.act_as('a2940000-0000-0000-0000-000000000001');
set local role authenticated;
select is((public.survey_results(current_date - 1, current_date) -> 'comments' -> 0 ->> 'comment'),
  'Muito simpáticos', 'administrador vê os comentários (sem nomes)');
select is((public.survey_results(current_date - 1, current_date) -> 'by_staff' -> 0 ->> 'n')::int, 1,
  'administrador vê o n.º de respostas do profissional');
select is((public.survey_results(current_date - 1, current_date) -> 'by_staff' -> 0 ->> 'avg')::numeric, 9.0,
  'administrador vê sempre a média do profissional (mesmo com poucas respostas)');
select is((public.survey_results(current_date - 1, current_date) -> 'comments' -> 0 ->> 'staff'), 'ProI',
  'administrador vê o profissional de cada comentário');
reset role;
select pg_temp.appt('000000000010', -40 - g, 'completed') from generate_series(1, 4) g;
insert into public.survey_responses (client_id, appointment_id, discipline_id, staff_id, score, answers, answered_at)
select client_id, id, 'physio', staff_id, 7,
       jsonb_build_array(jsonb_build_object('q', (select id from q where is_core), 'kind', 'nps',
                                            'label', 'x', 'value', 7)), now()
  from public.appointments
 where client_id = 'c2940000-0000-0000-0000-000000000010'
   and starts_at between now() - interval '50 days' and now() - interval '41 days';
select pg_temp.act_as('a2940000-0000-0000-0000-000000000001');
set local role authenticated;
select is((public.survey_results(current_date - 1, current_date) -> 'by_staff' -> 0 ->> 'avg')::numeric, 7.4,
  'média do profissional com 5 respostas');
select is((public.survey_results(current_date - 1, current_date) -> 'questions' -> 0 ->> 'n')::int, 5,
  'médias por pergunta');
-- Perguntas: o administrador muda; a principal não muda de tipo nem se desliga.
update public.survey_questions set label = 'Receção: simpatia e rapidez'
 where kind = 'stars' and sort = 50;
select is((select label from public.survey_questions where sort = 50), 'Receção: simpatia e rapidez',
  'administrador muda o texto de uma pergunta');
select throws_ok($$ update public.survey_questions set kind = 'stars' where is_core $$, '23514', null,
  'a pergunta principal não muda de tipo');
select throws_ok($$ update public.survey_questions set is_active = false where is_core $$, '23514', null,
  'a pergunta principal não se desliga');
select lives_ok($$ insert into public.survey_questions (kind, label, sort) values ('yesno', 'Recomendou-nos a alguém?', 90) $$,
  'acrescenta uma pergunta');
reset role;
select pg_temp.act_as('a2940000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ select public.survey_results(current_date - 1, current_date) $$, '42501', null,
  'profissional sem relatórios não vê');
select is((select count(*)::int from public.survey_responses), 0, 'profissional não lê as respostas');
update public.survey_questions set label = 'Mudado por quem não pode';
select is((select count(*)::int from public.survey_questions where label = 'Mudado por quem não pode'), 0,
  'sem «Mensagens» não muda as perguntas');
reset role;
insert into public.staff_permission_overrides (staff_id, permission_code, granted)
values ('52940000-0000-0000-0000-000000000002', 'reports.view', true);
set local role authenticated;
select ok((public.survey_results(current_date - 1, current_date) -> 'by_staff') = 'null'::jsonb,
  'com relatórios mas sem «por profissional»: não vê os profissionais');
select ok((public.survey_results(current_date - 1, current_date) -> 'comments' -> 0 -> 'staff') = 'null'::jsonb,
  'nem o profissional dos comentários');
reset role;
select set_config('request.jwt.claims', '', true);

-- 5. Deixar de receber e retirar a autorização ----------------------------------------------------
set local role anon;
select ok(public.messages_unsubscribe((select unsub_code from code)), 'link «deixar de receber» funciona');
reset role;
insert into public.client_consents (client_id, purpose, granted, source)
values ('c2940000-0000-0000-0000-00000000000d', 'surveys', false, 'reception');
select private.survey_outbox_skip(now());
select is((select status::text from public.message_outbox
            where kind = 'survey' and client_id = 'c2940000-0000-0000-0000-00000000000d'),
  'skipped', 'retirou a autorização antes do envio → não sai');

select * from finish();
rollback;

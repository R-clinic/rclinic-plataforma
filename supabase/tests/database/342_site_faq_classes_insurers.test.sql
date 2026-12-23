-- Site, 3.º pedido: perguntas frequentes (só quem gere o site; desligar, nunca apagar),
-- turmas de Pilates com lugares livres (sem alunos; instrutor só se estiver no site) e
-- seguros visíveis no site (desligados por omissão). Visitantes só pelas funções.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

insert into auth.users (id, email) values
  ('a3420000-0000-0000-0000-000000000001', 'admin@sitefaq.pt'),
  ('a3420000-0000-0000-0000-000000000002', 'rec@sitefaq.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('53420000-0000-0000-0000-000000000001', 'a3420000-0000-0000-0000-000000000001', 'Admin Faq', 'AF', 'admin@sitefaq.pt', 'admin'),
  ('53420000-0000-0000-0000-000000000002', 'a3420000-0000-0000-0000-000000000002', 'Instrutora Faq', 'IF', 'rec@sitefaq.pt', 'reception_basic');
insert into public.services (id, discipline_id, name, duration_min, price_cents) values
  ('5e342000-0000-0000-0000-000000000001', 'pilates', 'Pilates Faq', 50, 0);
insert into public.staff_services (staff_id, service_id) values
  ('53420000-0000-0000-0000-000000000002', '5e342000-0000-0000-0000-000000000001');
insert into public.resources (id, name, type, capacity) values
  ('4e342000-0000-0000-0000-000000000001', 'Estúdio Faq', 'studio', 6);
insert into public.clients (id, full_name) values
  ('c3420000-0000-0000-0000-00000000000a', 'Aluna Faq');

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

-- Perguntas frequentes
set local role anon;
select is((select count(*)::int from public.site_faqs()), 4, 'as 4 perguntas propostas aparecem no site');
select throws_ok($$ select * from public.site_faqs $$, '42501', null, 'visitantes não leem a tabela');
reset role;

select pg_temp.act_as('a3420000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ insert into public.site_faqs (question, answer) values ('Pergunta nova?', 'Resposta') $$,
  '42501', null, 'sem site.manage não acrescenta perguntas');
reset role;

select pg_temp.act_as('a3420000-0000-0000-0000-000000000001');
set local role authenticated;
select lives_ok($$ insert into public.site_faqs (question, answer, discipline_id, sort)
                   values ('Preciso de roupa própria?', 'Roupa confortável.', 'pilates', 9) $$,
  'administrador acrescenta uma pergunta de uma especialidade');
select throws_ok($$ insert into public.site_faqs (question, answer) values ('Oi?', 'x') $$,
  '23514', null, 'pergunta curta demais');
select isnt_empty($$ update public.site_faqs set is_active = false where question = 'Recebo um lembrete?' returning 1 $$,
  'administrador desliga uma pergunta');
select throws_ok($$ delete from public.site_faqs $$, '42501', null, 'as perguntas não se apagam');
reset role;

set local role anon;
select is((select count(*)::int from public.site_faqs()), 4, 'desligada sai, a nova entra');
select is((select slug from public.site_faqs() where question = 'Preciso de roupa própria?'), 'pilates',
  'com a página da especialidade');
reset role;

-- Turmas de Pilates
insert into public.class_templates (id, name, service_id, staff_id, resource_id, weekday, start_time, duration_min, capacity) values
  ('7c342000-0000-0000-0000-000000000001', 'Pilates manhã', '5e342000-0000-0000-0000-000000000001',
   '53420000-0000-0000-0000-000000000002', '4e342000-0000-0000-0000-000000000001', 2, '09:00', 50, 3),
  ('7c342000-0000-0000-0000-000000000002', 'Pilates antiga', '5e342000-0000-0000-0000-000000000001',
   '53420000-0000-0000-0000-000000000002', '4e342000-0000-0000-0000-000000000001', 3, '18:00', 50, 3);
update public.class_templates set is_active = false where id = '7c342000-0000-0000-0000-000000000002';
insert into public.class_memberships (template_id, client_id, starts_on) values
  ('7c342000-0000-0000-0000-000000000001', 'c3420000-0000-0000-0000-00000000000a', (now() at time zone 'Europe/Lisbon')::date);

set local role anon;
select is((select free_spots from public.site_pilates_classes() where id = '7c342000-0000-0000-0000-000000000001'), 2,
  'lugares livres = lotação − lugares fixos');
select is((select count(*)::int from public.site_pilates_classes() where id = '7c342000-0000-0000-0000-000000000002'), 0,
  'turma desativada não aparece');
select is((select instructor from public.site_pilates_classes() where id = '7c342000-0000-0000-0000-000000000001'), null,
  'instrutor fora do site não aparece');
select throws_ok($$ select * from public.class_templates $$, '42501', null, 'visitantes não leem as turmas');
reset role;
update public.staff_members set show_on_site = true where id = '53420000-0000-0000-0000-000000000002';
set local role anon;
select is((select instructor from public.site_pilates_classes() where id = '7c342000-0000-0000-0000-000000000001'),
  'Instrutora Faq', 'instrutor visível no site aparece');
select is((select starts_on from public.site_pilates_classes() where id = '7c342000-0000-0000-0000-000000000001'), null,
  'turma já começada não diz quando começa');
reset role;
update public.class_templates set starts_on = (now() at time zone 'Europe/Lisbon')::date + 10
 where id = '7c342000-0000-0000-0000-000000000001';
set local role anon;
select is((select starts_on from public.site_pilates_classes() where id = '7c342000-0000-0000-0000-000000000001'),
  (now() at time zone 'Europe/Lisbon')::date + 10, 'turma a começar mostra o dia');
reset role;

-- Seguros
insert into public.insurers (name, kind) values ('Seguro Faq', 'insurer'), ('Subsistema Faq', 'subsystem');
set local role anon;
select is((select count(*)::int from public.site_insurers() where name like '%Faq'), 0, 'por omissão nenhum aparece no site');
reset role;
update public.insurers set site_visible = true where name like '%Faq';
update public.insurers set is_active = false where name = 'Subsistema Faq';
set local role anon;
select is((select array_agg(name) from public.site_insurers() where name like '%Faq'), array['Seguro Faq'],
  'só os ativos e marcados para o site');
select throws_ok($$ select * from public.insurers $$, '42501', null, 'visitantes não leem a tabela dos seguros');
reset role;

select * from finish();
rollback;

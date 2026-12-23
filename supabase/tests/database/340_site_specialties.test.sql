-- Site: página por especialidade e «O que nos distingue». Endereços das especialidades
-- estáveis e sem repetir, textos editáveis só por quem gere o catálogo, pontos do site
-- só por quem gere o site, visitantes só pelas funções (só os pontos ligados).
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email) values
  ('a3400000-0000-0000-0000-000000000001', 'admin@sitesp.pt'),
  ('a3400000-0000-0000-0000-000000000002', 'rec@sitesp.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('53400000-0000-0000-0000-000000000001', 'a3400000-0000-0000-0000-000000000001', 'Admin Site', 'AS', 'admin@sitesp.pt', 'admin'),
  ('53400000-0000-0000-0000-000000000002', 'a3400000-0000-0000-0000-000000000002', 'Rec Site', 'RS', 'rec@sitesp.pt', 'reception_basic');

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

-- Endereços das especialidades
select is((select site_slug from public.disciplines where id = 'physio'), 'fisioterapia', 'Fisioterapia → /especialidades/fisioterapia');
select is((select site_slug from public.disciplines where id = 'speech'), 'terapia-da-fala', 'sem acentos e com hífens');
insert into public.disciplines (id, name, short_label) values ('osteo_t', 'Osteopatia Clínica', 'OSTEO');
select is((select site_slug from public.disciplines where id = 'osteo_t'), 'osteopatia-clinica', 'especialidade nova recebe o endereço pelo nome');
insert into public.disciplines (id, name, short_label) values ('osteo_u', 'Osteopatia — clínica', 'OSTU');
select is((select site_slug from public.disciplines where id = 'osteo_u'), 'osteopatia-clinica-2', 'endereço repetido leva número');
update public.disciplines set name = 'Osteopatia Geral' where id = 'osteo_t';
select is((select site_slug from public.disciplines where id = 'osteo_t'), 'osteopatia-clinica', 'mudar o nome não muda o endereço (links do Google)');
select throws_ok($$ update public.disciplines set site_slug = 'Com Espaços' where id = 'osteo_t' $$,
  '23514', null, 'endereço só com minúsculas, números e hífens');
select ok((select site_approach is not null and site_for_whom is not null from public.disciplines where id = 'physio'),
  'textos propostos para rever');

-- Visitantes: só pelas funções
set local role anon;
select is((select slug from public.site_disciplines() where id = 'physio'), 'fisioterapia', 'o site lê o endereço');
select ok((select approach is not null from public.site_disciplines() where id = 'physio'), 'o site lê «Como trabalhamos»');
select is((select count(*)::int from public.site_highlights()), 4, 'os 4 pontos propostos aparecem');
select throws_ok($$ select * from public.site_highlights $$, '42501', null, 'visitantes não leem a tabela');
reset role;

-- Quem não gere o site não muda os pontos
select pg_temp.act_as('a3400000-0000-0000-0000-000000000002');
set local role authenticated;
select is_empty($$ update public.site_highlights set title = 'Outro' returning 1 $$, 'sem site.manage não muda os pontos');
select throws_ok($$ insert into public.site_highlights (title, body) values ('Novo', 'Texto') $$,
  '42501', null, 'sem site.manage não acrescenta');
reset role;

-- O administrador desliga um ponto: deixa de aparecer, mas não se apaga
select pg_temp.act_as('a3400000-0000-0000-0000-000000000001');
set local role authenticated;
select isnt_empty($$ update public.site_highlights set is_active = false
                     where title = 'Consultas individuais' returning 1 $$, 'administrador desliga um ponto');
select throws_ok($$ delete from public.site_highlights $$, '42501', null, 'os pontos não se apagam');
reset role;

set local role anon;
select is((select count(*)::int from public.site_highlights()), 3, 'ponto desligado sai do site');
reset role;

select * from finish();
rollback;

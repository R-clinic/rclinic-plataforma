-- Site: visitas sem cookies — só contagens; visitantes acrescentam, só os relatórios leem.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email) values
  ('a9480000-0000-0000-0000-000000000001', 'adm@vis.pt'),
  ('a9480000-0000-0000-0000-000000000002', 'rec@vis.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('59480000-0000-0000-0000-000000000001', 'a9480000-0000-0000-0000-000000000001', 'Adm Vis', 'Adm', 'adm@vis.pt', 'admin'),
  ('59480000-0000-0000-0000-000000000002', 'a9480000-0000-0000-0000-000000000002', 'Rec Vis', 'Rec', 'rec@vis.pt', 'reception');

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

set local role anon;
select lives_ok($$ select public.site_visit_add('/especialidades/fisioterapia', 'view', 'google', 'mobile') $$,
  'visitante conta uma página vista');
select public.site_visit_add('/especialidades/fisioterapia', 'view', 'google', 'mobile');
select public.site_visit_add('/especialidades/fisioterapia', 'book', 'internal', 'mobile');
select public.site_visit_add('/', 'view', 'direct', 'desktop');
select public.site_visit_add('/<script>', 'view', 'direct', 'desktop');
select public.site_visit_add('/', 'outro', 'direct', 'desktop');
select throws_ok($$ select * from public.site_visits $$, '42501', null, 'visitante não lê a tabela');
select throws_ok($$ select public.site_visit_stats(current_date, current_date) $$, '42501', null,
  'nem os números');
reset role;

select is((select hits from public.site_visits where path = '/especialidades/fisioterapia' and kind = 'view'),
  2, 'repetidos juntam-se no mesmo dia');
select is((select count(*)::int from public.site_visits), 3, 'endereços e tipos inválidos são ignorados');
select is((select count(*)::int from information_schema.columns
            where table_schema = 'public' and table_name = 'site_visits'), 6,
  'só dia, página, tipo, origem, aparelho e contagem');

select pg_temp.act_as('a9480000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ select public.site_visit_stats(current_date, current_date) $$, '42501', null,
  'sem reports.view não vê');
reset role;

select pg_temp.act_as('a9480000-0000-0000-0000-000000000001');
set local role authenticated;
select is((public.site_visit_stats(current_date, current_date) ->> 'views')::int, 3, 'administrador vê o total');
select is((public.site_visit_stats(current_date, current_date) -> 'by_device' ->> 'mobile')::int, 2, 'por aparelho');
select throws_ok($$ select public.site_visit_stats(current_date - 400, current_date) $$, '22023', null,
  'no máximo um ano');
reset role;

select * from finish();
rollback;

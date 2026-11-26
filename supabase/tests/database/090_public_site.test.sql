-- Site público: anónimos só veem o que é para mostrar.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email) values
  ('a9000000-0000-0000-0000-000000000001', 'adm@site.pt'),
  ('a9000000-0000-0000-0000-000000000002', 'rec@site.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id, show_on_site, site_title) values
  ('59000000-0000-0000-0000-000000000001', 'a9000000-0000-0000-0000-000000000001', 'Ana Visível', 'Ana', 'adm@site.pt', 'admin', true, 'Fisioterapeuta'),
  ('59000000-0000-0000-0000-000000000002', 'a9000000-0000-0000-0000-000000000002', 'Rui Escondido', 'Rui', 'rec@site.pt', 'reception', false, null);
insert into public.staff_disciplines values ('59000000-0000-0000-0000-000000000001', 'physio');
update public.staff_members set show_on_site = false where id::text not like '59000000%';
insert into public.site_promotions (title, starts_on, ends_on, is_active) values
  ('Em vigor', current_date - 1, current_date + 5, true),
  ('Sem fim', current_date, null, true),
  ('Futura', current_date + 3, null, true),
  ('Acabou', current_date - 10, current_date - 1, true),
  ('Desligada', current_date - 1, null, false);
update public.site_settings set phone_e164 = '+351234000000', company_name = 'Rclinic, Lda';

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

set local role anon;
select is((select phone_e164 from public.site_info()), '+351234000000', 'anónimo vê os contactos da clínica');
select is((select array_agg(title order by title) from public.site_current_promotions()),
  array['Em vigor', 'Sem fim'], 'só as promoções em vigor e ligadas');
select is((select array_agg(name) from public.site_team()), array['Ana Visível'], 'só a equipa marcada para o site');
select is((select specialties from public.site_team()), array['Fisioterapia'], 'com as especialidades');
select ok((select count(*) from public.site_disciplines()) >= 5, 'especialidades ativas');
select throws_ok($$ select * from public.site_settings $$, '42501', null, 'anónimo não lê a tabela');
select throws_ok($$ select * from public.site_promotions $$, '42501', null, 'nem as promoções diretamente');
select throws_ok($$ select * from public.staff_members $$, '42501', null, 'nem a equipa');
reset role;

-- Quem pode editar
select pg_temp.act_as('a9000000-0000-0000-0000-000000000002');
set local role authenticated;
with u as (update public.site_settings set city = 'X' returning 1)
select is((select count(*)::int from u), 0, 'receção não muda os dados do site');
select throws_ok($$ insert into public.site_promotions (title, starts_on) values ('Nova', current_date) $$,
  '42501', null, 'receção não cria promoções');
select throws_ok($$ select public.set_staff_site('59000000-0000-0000-0000-000000000002', true, 'Receção') $$,
  '42501', null, 'receção não escolhe quem aparece no site');
reset role;

select pg_temp.act_as('a9000000-0000-0000-0000-000000000001');
set local role authenticated;
select lives_ok($$ insert into public.site_promotions (title, starts_on) values ('Nova', current_date) $$,
  'administrador cria promoções');
select lives_ok($$ select public.set_staff_site('59000000-0000-0000-0000-000000000002', true, 'Receção') $$,
  'administrador escolhe quem aparece no site');
select throws_ok($$ insert into public.site_promotions (title, starts_on, ends_on) values ('Errada', current_date, current_date - 1) $$,
  '23514', null, 'fim antes do início: recusado');
reset role;

select * from finish();
rollback;

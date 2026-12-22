-- Avaliações do Google no site: interruptor desligado por omissão, ligar exige o Place ID,
-- só quem gere o site muda, e os visitantes só recebem o Place ID com a secção ligada.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email) values
  ('a3100000-0000-0000-0000-000000000001', 'admin@avaliacoes.pt'),
  ('a3100000-0000-0000-0000-000000000002', 'rec@avaliacoes.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('53100000-0000-0000-0000-000000000001', 'a3100000-0000-0000-0000-000000000001', 'Admin Aval', 'AA', 'admin@avaliacoes.pt', 'admin'),
  ('53100000-0000-0000-0000-000000000002', 'a3100000-0000-0000-0000-000000000002', 'Rec Aval', 'RA', 'rec@avaliacoes.pt', 'reception');

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

select is((select google_reviews_enabled from public.site_settings), false, 'desligado por omissão');

set local role anon;
select is(public.site_google_reviews(), null, 'desligado: visitantes não recebem nada');
reset role;

select throws_ok($$ update public.site_settings set google_reviews_enabled = true, google_place_id = null $$,
  '23514', null, 'ligar exige o Place ID');
select throws_ok($$ update public.site_settings set google_place_id = 'https://maps.google.com/x' $$,
  '23514', null, 'Place ID só com letras, números, _ e -');

-- A receção não gere o site: a mudança não passa (RLS).
select pg_temp.act_as('a3100000-0000-0000-0000-000000000002');
set local role authenticated;
select is_empty($$ update public.site_settings set google_place_id = 'ChIJ_exemplo_1234567' returning 1 $$,
  'sem site.manage não muda');
reset role;

select pg_temp.act_as('a3100000-0000-0000-0000-000000000001');
set local role authenticated;
select isnt_empty($$ update public.site_settings
                        set google_place_id = 'ChIJ_exemplo_1234567' returning 1 $$, 'administrador guarda o Place ID');
reset role;

set local role anon;
select is(public.site_google_reviews(), null, 'com Place ID mas desligado: nada');
reset role;

select pg_temp.act_as('a3100000-0000-0000-0000-000000000001');
set local role authenticated;
update public.site_settings set google_reviews_enabled = true;
reset role;

set local role anon;
select is(public.site_google_reviews(), 'ChIJ_exemplo_1234567', 'ligado: visitantes recebem o Place ID');
select throws_ok($$ select * from public.site_settings $$, '42501', null, 'visitantes não leem a tabela');
reset role;

select * from finish();
rollback;

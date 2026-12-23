-- Site: fotografias do espaço e da equipa. Só quem gere o site acrescenta/esconde; a imagem
-- não muda; a da equipa exige a autorização e uma só fica à vista por pessoa; máximo de 12
-- do espaço; visitantes só pelas funções e só o que está à vista; nada se apaga.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

insert into auth.users (id, email) values
  ('a3410000-0000-0000-0000-000000000001', 'admin@sitefoto.pt'),
  ('a3410000-0000-0000-0000-000000000002', 'rec@sitefoto.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id, show_on_site) values
  ('53410000-0000-0000-0000-000000000001', 'a3410000-0000-0000-0000-000000000001', 'Admin Foto', 'AF', 'admin@sitefoto.pt', 'admin', true),
  ('53410000-0000-0000-0000-000000000002', 'a3410000-0000-0000-0000-000000000002', 'Rec Foto', 'RF', 'rec@sitefoto.pt', 'reception_basic', false);

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

-- Quem não gere o site não acrescenta
select pg_temp.act_as('a3410000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ insert into public.site_photos (kind, alt, width, height, size_bytes, content)
                    values ('space', 'Receção', 1600, 1067, 2000, decode('ffd8ff' || repeat('00', 1997), 'hex')) $$,
  '42501', null, 'sem site.manage não acrescenta fotografias');
reset role;

select pg_temp.act_as('a3410000-0000-0000-0000-000000000001');
set local role authenticated;
select lives_ok($$ insert into public.site_photos (id, kind, alt, width, height, size_bytes, content)
                   values ('f3410000-0000-0000-0000-000000000001', 'space', 'Receção da clínica', 1600, 1067, 2000, decode('ffd8ff' || repeat('00', 1997), 'hex')) $$,
  'administrador acrescenta uma fotografia do espaço');
select lives_ok($$ insert into public.site_photos (id, kind, discipline_id, alt, width, height, size_bytes, content)
                   values ('f3410000-0000-0000-0000-000000000002', 'space', 'pilates', 'Estúdio de Pilates', 1600, 1067, 2000, decode('ffd8ff' || repeat('00', 1997), 'hex')) $$,
  'fotografia do espaço ligada a uma especialidade');
select throws_ok($$ insert into public.site_photos (kind, alt, width, height, size_bytes, content)
                    values ('space', 'Errada', 1600, 1067, 5, decode('ffd8ff' || repeat('00', 1997), 'hex')) $$,
  '23514', null, 'o tamanho tem de bater certo');
select throws_ok($$ insert into public.site_photos (kind, alt, width, height, size_bytes, content)
                    values ('space', 'Enorme', 1600, 1067, 1600000, decode('ffd8ff' || repeat('00', 1599997), 'hex')) $$,
  '23514', null, 'no máximo 1,5 MB');
select throws_ok($$ insert into public.site_photos (kind, staff_id, alt, width, height, size_bytes, content)
                    values ('team', '53410000-0000-0000-0000-000000000001', 'Admin Foto', 800, 800, 2000, decode('ffd8ff' || repeat('00', 1997), 'hex')) $$,
  '23514', null, 'fotografia da equipa sem autorização é recusada');
select lives_ok($$ insert into public.site_photos (id, kind, staff_id, alt, width, height, size_bytes, content, consent_at)
                   values ('f3410000-0000-0000-0000-000000000003', 'team', '53410000-0000-0000-0000-000000000001', 'Admin Foto', 800, 800, 2000, decode('ffd8ff' || repeat('00', 1997), 'hex'), now()) $$,
  'fotografia da equipa com autorização');
select is((select consent_by from public.site_photos where id = 'f3410000-0000-0000-0000-000000000003'),
  '53410000-0000-0000-0000-000000000001'::uuid, 'fica registado quem registou a autorização');
select lives_ok($$ insert into public.site_photos (id, kind, staff_id, alt, width, height, size_bytes, content, consent_at)
                   values ('f3410000-0000-0000-0000-000000000004', 'team', '53410000-0000-0000-0000-000000000001', 'Admin Foto nova', 800, 800, 2000, decode('ffd8ff' || repeat('00', 1997), 'hex'), now()) $$,
  'nova fotografia da mesma pessoa');
select ok(not (select is_active from public.site_photos where id = 'f3410000-0000-0000-0000-000000000003'),
  'a fotografia anterior da pessoa fica escondida');
select throws_ok($$ update public.site_photos set content = decode('ffd8ff' || repeat('00', 2997), 'hex'), size_bytes = 3000
                    where id = 'f3410000-0000-0000-0000-000000000001' $$,
  '23514', 'a fotografia não muda: acrescente outra', 'a imagem não muda depois de guardada');
select lives_ok($$ update public.site_photos set alt = 'Receção', sort = 3 where id = 'f3410000-0000-0000-0000-000000000001' $$,
  'a descrição e a ordem mudam');
select throws_ok($$ delete from public.site_photos $$, '42501', null, 'as fotografias não se apagam');
reset role;

-- Visitantes: só pelas funções
set local role anon;
select is((select count(*)::int from public.site_photos()), 2, 'o site lê as fotografias do espaço');
select is((select slug from public.site_photos() where id = 'f3410000-0000-0000-0000-000000000002'), 'pilates',
  'com a página da especialidade');
select is((select photo_id from public.site_team() where name = 'Admin Foto'),
  'f3410000-0000-0000-0000-000000000004'::uuid, 'a equipa mostra a fotografia à vista');
select is((select count(*)::int from public.site_photo_file('f3410000-0000-0000-0000-000000000003')), 0,
  'fotografia escondida não se abre');
select is((select count(*)::int from public.site_photo_file('f3410000-0000-0000-0000-000000000001')), 1,
  'fotografia à vista abre-se');
select throws_ok($$ select * from public.site_photos $$, '42501', null, 'visitantes não leem a tabela');
reset role;

-- Máximo de 12 do espaço à vista
insert into public.site_photos (kind, alt, width, height, size_bytes, content)
  select 'space', 'Espaço ' || g, 1600, 1067, 2000, decode('ffd8ff' || repeat('00', 1997), 'hex') from generate_series(1, 10) g;
select throws_ok($$ insert into public.site_photos (kind, alt, width, height, size_bytes, content)
                    values ('space', 'A mais', 1600, 1067, 2000, decode('ffd8ff' || repeat('00', 1997), 'hex')) $$,
  '23514', 'no máximo 12 fotografias do espaço à vista', 'no máximo 12 fotografias do espaço à vista');

select * from finish();
rollback;

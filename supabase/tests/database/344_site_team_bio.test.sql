-- Site: apresentação dos profissionais e «Marcar com …» (só quem se marca online).
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email) values ('a9440000-0000-0000-0000-000000000001', 'adm@bio.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id, show_on_site, has_agenda, online_booking) values
  ('59440000-0000-0000-0000-000000000001', 'a9440000-0000-0000-0000-000000000001', 'Bia Online', 'Bia', 'adm@bio.pt', 'admin', true, true, true),
  ('59440000-0000-0000-0000-000000000002', null, 'Rui Só Balcão', 'Rui', 'rui@bio.pt', 'clinician', true, true, false);
update public.staff_members set show_on_site = false where id::text not like '59440000%';

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

select pg_temp.act_as('a9440000-0000-0000-0000-000000000001');
set local role authenticated;
select lives_ok($$ select public.set_staff_site('59440000-0000-0000-0000-000000000001', true, 'Fisioterapeuta', '  Licenciada em Fisioterapia.  ') $$,
  'administrador escreve a apresentação');
select lives_ok($$ select public.set_staff_site('59440000-0000-0000-0000-000000000001', true, 'Fisioterapeuta') $$,
  'sem apresentação (3 argumentos): fica como estava');
reset role;

set local role anon;
select is((select bio from public.site_team() where name = 'Bia Online'), 'Licenciada em Fisioterapia.',
  'visitante vê a apresentação (sem espaços a mais)');
select is((select booking_staff from public.site_team() where name = 'Bia Online'),
  '59440000-0000-0000-0000-000000000001'::uuid, 'quem se marca online tem o link «Marcar com»');
select is((select booking_staff from public.site_team() where name = 'Rui Só Balcão'), null::uuid,
  'quem não se marca online não tem');
reset role;

select pg_temp.act_as('a9440000-0000-0000-0000-000000000001');
set local role authenticated;
select lives_ok($$ select public.set_staff_site('59440000-0000-0000-0000-000000000001', true, 'Fisioterapeuta', '') $$,
  'vazio apaga a apresentação');
reset role;
select is((select site_bio from public.staff_members where id = '59440000-0000-0000-0000-000000000001'), null,
  'apresentação apagada');

select * from finish();
rollback;

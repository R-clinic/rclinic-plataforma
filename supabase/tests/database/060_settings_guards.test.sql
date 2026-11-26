-- Proteções das Definições: ninguém fica trancado fora.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id, email) values
  ('a6000000-0000-0000-0000-000000000001', 'adm1@guard.pt'),
  ('a6000000-0000-0000-0000-000000000002', 'adm2@guard.pt'),
  ('a6000000-0000-0000-0000-000000000003', 'rec@guard.pt');
-- Começar sem outros administradores com conta (o seed não tem contas).
update public.staff_members set role_id = 'reception' where role_id = 'admin' and user_id is null;
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('56000000-0000-0000-0000-000000000001', 'a6000000-0000-0000-0000-000000000001', 'Admin Um', 'Adm1', 'adm1@guard.pt', 'admin'),
  ('56000000-0000-0000-0000-000000000003', 'a6000000-0000-0000-0000-000000000003', 'Rec G', 'Rec', 'rec@guard.pt', 'reception');

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

select pg_temp.act_as('a6000000-0000-0000-0000-000000000001');
set local role authenticated;

select throws_ok(
  $$ update public.staff_members set is_active = false where id = '56000000-0000-0000-0000-000000000001' $$,
  '23514', 'tem de ficar pelo menos um administrador ativo',
  'o único administrador não se pode desativar');
select throws_ok(
  $$ update public.staff_members set role_id = 'reception' where id = '56000000-0000-0000-0000-000000000001' $$,
  '23514', null, 'nem mudar de perfil');

-- Com um segundo administrador já pode
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('56000000-0000-0000-0000-000000000002', 'a6000000-0000-0000-0000-000000000002', 'Admin Dois', 'Adm2', 'adm2@guard.pt', 'admin');
select lives_ok(
  $$ update public.staff_members set role_id = 'reception' where id = '56000000-0000-0000-0000-000000000002' $$,
  'com outro administrador, um pode deixar de o ser');
select lives_ok(
  $$ update public.staff_members set calendar_color = '#112233' where id = '56000000-0000-0000-0000-000000000001' $$,
  'mudar a cor do administrador não é problema');

select throws_ok(
  $$ delete from public.role_permissions where role_id = 'admin' and permission_code = 'staff.manage' $$,
  '23514', null, 'o perfil Administrador não perde permissões');
select lives_ok(
  $$ delete from public.role_permissions where role_id = 'reception' and permission_code = 'agenda.outside_hours' $$,
  'outros perfis podem perder permissões');

select throws_ok(
  $$ insert into public.staff_permission_overrides values ('56000000-0000-0000-0000-000000000001', 'staff.manage', false) $$,
  '23514', null, 'sem exceções para administradores');

-- Exceções antigas desaparecem quando a pessoa passa a administradora
insert into public.staff_permission_overrides values ('56000000-0000-0000-0000-000000000003', 'audit.view', true);
update public.staff_members set role_id = 'admin' where id = '56000000-0000-0000-0000-000000000003';
select is(
  (select count(*)::int from public.staff_permission_overrides where staff_id = '56000000-0000-0000-0000-000000000003'),
  0, 'passar a administrador limpa as exceções');

select throws_ok(
  $$ delete from public.roles where id = 'reception' $$,
  '23514', null, 'perfis de sistema não se apagam');

reset role;

-- Sem sessão (servidor/manutenção) a proteção não se aplica
select set_config('request.jwt.claims', '', true);
select lives_ok(
  $$ update public.staff_members set role_id = 'reception' where role_id = 'admin' $$,
  'o servidor pode mudar administradores (ex.: apagar contas de teste)');

-- Ligar a conta: só o servidor (service_role)
insert into auth.users (id, email) values ('a6000000-0000-0000-0000-000000000004', 'Nova@Guard.pt');
insert into public.staff_members (id, full_name, display_name, email, role_id) values
  ('56000000-0000-0000-0000-000000000004', 'Nova G', 'Nova', 'nova@guard.pt', 'clinician');
select pg_temp.act_as('a6000000-0000-0000-0000-000000000001');
set local role authenticated;
select throws_ok(
  $$ select public.link_staff_account('56000000-0000-0000-0000-000000000004') $$,
  '42501', null, 'a equipa não liga contas diretamente');
reset role;
set local role service_role;
select is(public.link_staff_account('56000000-0000-0000-0000-000000000004'),
  'a6000000-0000-0000-0000-000000000004'::uuid, 'servidor liga a conta com o mesmo email');
reset role;
select is((select user_id from public.staff_members where id = '56000000-0000-0000-0000-000000000004'),
  'a6000000-0000-0000-0000-000000000004'::uuid, 'membro ficou ligado à conta');

select * from finish();
rollback;

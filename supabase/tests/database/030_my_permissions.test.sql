-- Permissões efetivas mostradas à app.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into auth.users (id, email) values
  ('a3000000-0000-0000-0000-000000000001', 'rec@perm.pt'),
  ('a3000000-0000-0000-0000-000000000002', 'pro@perm.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('53000000-0000-0000-0000-000000000001', 'a3000000-0000-0000-0000-000000000001', 'Rec P', 'Rec', 'rec@perm.pt', 'reception'),
  ('53000000-0000-0000-0000-000000000002', 'a3000000-0000-0000-0000-000000000002', 'Pro P', 'Pro', 'pro@perm.pt', 'clinician');

create function pg_temp.act_as(p_uid uuid, p_aal text default 'aal2')
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal)::text, true);
$$;

set local role anon;
select throws_ok($$ select public.my_permissions() $$, '42501', null, 'anónimo não pode pedir permissões');
reset role;

select pg_temp.act_as('a3000000-0000-0000-0000-000000000001');
set local role authenticated;
select ok('agenda.manage' = any (public.my_permissions()), 'receção: pode gerir a agenda');
select ok(not ('reports.billing' = any (public.my_permissions())), 'receção: não vê relatórios de faturação');
reset role;

insert into public.staff_permission_overrides values ('53000000-0000-0000-0000-000000000002', 'agenda.view_all', true);
select pg_temp.act_as('a3000000-0000-0000-0000-000000000002');
set local role authenticated;
select ok('agenda.view_all' = any (public.my_permissions()), 'profissional com exceção: vê a agenda de todos');
reset role;

update private.auth_settings set require_mfa = true;
select pg_temp.act_as('a3000000-0000-0000-0000-000000000002', 'aal1');
set local role authenticated;
select is(public.my_permissions(), '{}'::text[], '2.º fator exigido e sem código: nenhuma permissão');
reset role;

select * from finish();
rollback;

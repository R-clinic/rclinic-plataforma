-- 2.º fator opcional (com interruptor) e bloqueio de tentativas de entrada.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email) values ('a4000000-0000-0000-0000-000000000001', 'rec@mfa.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('54000000-0000-0000-0000-000000000001', 'a4000000-0000-0000-0000-000000000001', 'Rec M', 'Rec', 'rec@mfa.pt', 'reception');
insert into public.clients (id, full_name) values ('c4000000-0000-0000-0000-000000000001', 'Cliente MFA');

create function pg_temp.act_as(p_uid uuid, p_aal text)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal)::text, true);
$$;

-- ---------------------------------------------------------------------------
-- 2.º fator desligado (definição atual)
-- ---------------------------------------------------------------------------
select is((select require_mfa from private.auth_settings), false, 'por agora o 2.º fator não é exigido');

select pg_temp.act_as('a4000000-0000-0000-0000-000000000001', 'aal1');
set local role authenticated;
select is(public.auth_requires_mfa(), false, 'a app sabe que não deve pedir o código');
select is((select count(*)::int from public.clients where id = 'c4000000-0000-0000-0000-000000000001'), 1,
  'sem 2.º fator exigido: a receção vê clientes só com palavra-passe');
reset role;

-- ---------------------------------------------------------------------------
-- Interruptor: voltar a exigir o 2.º fator
-- ---------------------------------------------------------------------------
update private.auth_settings set require_mfa = true;
select pg_temp.act_as('a4000000-0000-0000-0000-000000000001', 'aal1');
set local role authenticated;
select is(public.auth_requires_mfa(), true, 'com o interruptor ligado, a app pede o código');
select is((select count(*)::int from public.clients where id = 'c4000000-0000-0000-0000-000000000001'), 0,
  'com o interruptor ligado e sem código: não vê clientes');
reset role;
select pg_temp.act_as('a4000000-0000-0000-0000-000000000001', 'aal2');
set local role authenticated;
select is((select count(*)::int from public.clients where id = 'c4000000-0000-0000-0000-000000000001'), 1,
  'com o interruptor ligado e com código: vê clientes');
reset role;
update private.auth_settings set require_mfa = false;

-- ---------------------------------------------------------------------------
-- Bloqueio de tentativas
-- ---------------------------------------------------------------------------
set local role service_role;
select is(public.login_register_attempt(repeat('a', 64), false), null, '1.ª falha: ainda não bloqueia');
select is(
  (select count(*)::int from generate_series(2, 7) g
    where public.login_register_attempt(repeat('a', 64), false) is not null),
  0, 'até 7 falhas: não bloqueia');
select isnt(public.login_register_attempt(repeat('a', 64), false), null, '8.ª falha seguida: bloqueia a conta');
select isnt(public.login_locked_until(repeat('a', 64)), null, 'a conta aparece bloqueada');
select is(public.login_register_attempt(repeat('b', 64), true), null, 'entrada certa limpa o registo');
reset role;

set local role authenticated;
select throws_ok($$ select public.login_locked_until(repeat('a', 64)) $$, '42501', null,
  'só o servidor (service_role) consulta os bloqueios');
reset role;

select * from finish();
rollback;

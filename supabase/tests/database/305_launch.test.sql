-- Preparar o arranque: estado só para system.status, passos à mão, erros agrupados com aviso.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into auth.users (id, email) values
  ('a3050000-0000-0000-0000-000000000001', 'admin@arranque.pt'),
  ('a3050000-0000-0000-0000-000000000002', 'rececao@arranque.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('53050000-0000-0000-0000-000000000001', 'a3050000-0000-0000-0000-000000000001', 'Admin Arranque', 'AA', 'admin@arranque.pt', 'admin'),
  ('53050000-0000-0000-0000-000000000002', 'a3050000-0000-0000-0000-000000000002', 'Rececao Arranque', 'RA', 'rececao@arranque.pt', 'reception');
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values
  ('a3050000-0000-0000-0000-000000000001', 'https://push.example/admin', repeat('p', 40), repeat('a', 16)),
  ('a3050000-0000-0000-0000-000000000002', 'https://push.example/rececao', repeat('p', 40), repeat('a', 16));
delete from public.message_outbox where kind = 'staff_alert';

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

-- 1. Só o administrador ----------------------------------------------------------------------
select pg_temp.act_as('a3050000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ select public.launch_status() $$, '42501', null, 'receção não vê o estado');
select throws_ok($$ select public.launch_task_set('supabase_pro', true) $$, '42501', null, 'receção não marca passos');
select is_empty($$ select 1 from public.app_errors $$, 'receção não lê os erros');
reset role;

select pg_temp.act_as('a3050000-0000-0000-0000-000000000001');
set local role authenticated;
select ok(public.launch_status() ? 'require_mfa', 'administrador vê o estado');
select ok((public.launch_status() -> 'cron_jobs') @> '["mensagens"]'::jsonb, 'vê as tarefas automáticas');
select ok((public.launch_status() ->> 'admins_with_account')::int >= 1, 'conta administradores');

-- 2. Passos à mão ------------------------------------------------------------------------------
select lives_ok($$ select public.launch_task_set('supabase_pro', true, 'Feito a 22/12') $$, 'marca um passo');
select is((select done from public.launch_tasks where key = 'supabase_pro'), true, 'fica feito');
select lives_ok($$ select public.launch_task_set('supabase_pro', false) $$, 'desfaz');
select is((select (done, note, updated_by) from public.launch_tasks where key = 'supabase_pro'),
          (false, null::text, '53050000-0000-0000-0000-000000000001'::uuid), 'desfeito, com quem');
select throws_ok($$ select public.launch_task_set('Com Espaços', true) $$, '23514', null, 'chave inválida');
select throws_ok($$ insert into public.launch_tasks (key) values ('x_y') $$, '42501', null,
                 'não se escreve na tabela diretamente');
reset role;

-- 3. Erros: só o servidor regista; repetidos juntam-se; um aviso -------------------------------
set local role service_role;
select public.app_error_log('server', 'GET /agenda', 'TypeError', 'x is not a function', '123', 'abcdef12');
select public.app_error_log('server', 'GET /agenda', 'TypeError', 'x is not a function', '456', 'abcdef12');
select public.app_error_log('browser', '/cliente', 'Error', 'falhou', null, 'ffff0000');
reset role;
select is((select hits from public.app_errors where fingerprint = 'abcdef12'), 2, 'o mesmo erro junta-se (2 vezes)');
select is((select count(*)::int from public.app_errors where fingerprint in ('abcdef12', 'ffff0000')), 2,
          'dois tipos de erro');
select is((select array_agg(m.staff_id) from public.message_outbox m where m.kind = 'staff_alert'),
          array['53050000-0000-0000-0000-000000000001'::uuid],
          'uma só notificação, só para o administrador (no máximo uma por hora)');

-- 4. «Já vi» ------------------------------------------------------------------------------------
select pg_temp.act_as('a3050000-0000-0000-0000-000000000001');
set local role authenticated;
select is((public.launch_status() ->> 'errors_open')::int, 2, '2 erros por ver');
select is(public.app_errors_seen(array(select id from public.app_errors)), 2, 'marca como vistos');
select is((public.launch_status() ->> 'errors_open')::int, 0, 'nenhum por ver');
reset role;

select * from finish();
rollback;

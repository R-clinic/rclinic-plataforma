-- Site: «Ligamos-lhe» — pedido do visitante, lista da receção, limpeza dos dados pessoais.
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

insert into auth.users (id, email) values
  ('a9460000-0000-0000-0000-000000000001', 'rec@cb.pt'),
  ('a9460000-0000-0000-0000-000000000002', 'pro@cb.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('59460000-0000-0000-0000-000000000001', 'a9460000-0000-0000-0000-000000000001', 'Rece Cb', 'Rec', 'rec@cb.pt', 'reception'),
  ('59460000-0000-0000-0000-000000000002', 'a9460000-0000-0000-0000-000000000002', 'Pro Cb', 'Pro', 'pro@cb.pt', 'clinician');

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

set local role anon;
select throws_ok($$ select public.site_callback_request('Maria Teste', '+351912345001', 'morning', 'fisioterapia', false) $$,
  '23514', null, 'sem autorização: recusado');
select lives_ok($$ select public.site_callback_request('  Maria   Teste ', '+351912345001', 'morning', 'fisioterapia', true) $$,
  'visitante deixa o pedido');
select throws_ok($$ select public.site_callback_request('Maria Teste', '+351912345001', 'any', null, true) $$,
  '23514', null, 'o mesmo telemóvel em aberto nas últimas 24 h: recusado');
select throws_ok($$ select public.site_callback_request('X', '+351912345002', 'any', null, true) $$,
  '23514', null, 'nome curto demais: recusado');
select throws_ok($$ select public.site_callback_request('Rui', '912', 'any', null, true) $$,
  '23514', null, 'telemóvel inválido: recusado');
select throws_ok($$ select * from public.callback_requests $$, '42501', null, 'visitante não lê os pedidos');
select throws_ok($$ select * from public.callback_requests_open() $$, '42501', null, 'nem a lista');
reset role;

select is((select name from public.callback_requests where phone_e164 = '+351912345001'), 'Maria Teste',
  'nome sem espaços a mais');
select is((select discipline_id from public.callback_requests where phone_e164 = '+351912345001'), 'physio',
  'com a especialidade da página');

select pg_temp.act_as('a9460000-0000-0000-0000-000000000002');
set local role authenticated;
select is((select count(*)::int from public.callback_requests_open()), 0, 'profissional sem agenda.manage não vê');
reset role;

select pg_temp.act_as('a9460000-0000-0000-0000-000000000001');
set local role authenticated;
select is((select name from public.callback_requests_open() where phone_e164 = '+351912345001'), 'Maria Teste',
  'a receção vê o pedido');
select lives_ok($$ select public.callback_request_set((select id from public.callback_requests_open() where phone_e164 = '+351912345001'), 'no_answer') $$,
  '«Não atendeu» fica na lista');
select is((select attempts from public.callback_requests_open() where phone_e164 = '+351912345001'), 1::smallint,
  'com uma tentativa');
select lives_ok($$ select public.callback_request_set((select id from public.callback_requests_open() where phone_e164 = '+351912345001'), 'booked') $$,
  '«Marcou» fecha');
reset role;

-- 31 dias depois de fechado, os dados pessoais apagam-se.
update public.callback_requests set closed_at = now() - interval '31 days' where phone_e164 = '+351912345001';
select private.callback_requests_cleanup();
select is((select count(*)::int from public.callback_requests
            where erased_at is not null and name is null and phone_e164 is null and outcome = 'booked'), 1,
  'limpeza: fica só o resultado, sem nome nem telemóvel');

select * from finish();
rollback;

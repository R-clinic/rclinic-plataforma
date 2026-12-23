-- Venda a meio: só payments.manage guarda/lê; uma aberta por cliente (guardar outra vez substitui);
-- registar/descartar fecha; fichas juntas levam a venda guardada.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email) values
  ('a3290000-0000-0000-0000-000000000001', 'rec@rasc.pt'),
  ('a3290000-0000-0000-0000-000000000002', 'fis@rasc.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('53290000-0000-0000-0000-000000000001', 'a3290000-0000-0000-0000-000000000001', 'Rita Rasc', 'Rita', 'rec@rasc.pt', 'reception'),
  ('53290000-0000-0000-0000-000000000002', 'a3290000-0000-0000-0000-000000000002', 'Filipe Rasc', 'Filipe', 'fis@rasc.pt', 'clinician');
insert into public.clients (id, full_name) values
  ('c3290000-0000-0000-0000-00000000000a', 'Ana Rasc'),
  ('c3290000-0000-0000-0000-00000000000b', 'Ana Rasc (repetida)');

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

select pg_temp.act_as('a3290000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ select public.sale_draft_save('c3290000-0000-0000-0000-00000000000a',
  '[{"kind":"other","label":"Bola","amount":"10,00"}]') $$, '42501', null, 'sem payments.manage não guarda');
select is_empty($$ select * from public.sale_drafts_open() $$, 'nem lê');
reset role;

select pg_temp.act_as('a3290000-0000-0000-0000-000000000001');
set local role authenticated;
select throws_ok($$ select public.sale_draft_save('c3290000-0000-0000-0000-00000000000a', '[]') $$, '23514', null,
  'venda vazia não');
select throws_ok($$ select public.sale_draft_save('c3290000-0000-0000-0000-00000000000a', '[{"kind":"x"}]') $$,
  '23514', null, 'linha inválida não');
create temp table ids (n int, id uuid) on commit drop;
insert into ids select 1, public.sale_draft_save('c3290000-0000-0000-0000-00000000000a',
  '[{"kind":"other","label":"Bola","amount":"10,00"},{"kind":"other","label":"Banda","amount":"5,5"}]', 'cash');
select is((select total_cents from public.sale_drafts_open('c3290000-0000-0000-0000-00000000000a')), 1550,
  'total para a lista');
insert into ids select 2, public.sale_draft_save('c3290000-0000-0000-0000-00000000000a',
  '[{"kind":"other","label":"Bola","amount":"12,00"}]', null);
select is((select id from ids where n = 2), (select id from ids where n = 1), 'guardar outra vez substitui a mesma');
select is((select count(*)::int from public.sale_drafts_open()), 1, 'uma aberta por cliente');
select is((select updated_by_name from public.sale_drafts_open()), 'Rita', 'com quem guardou');
select ok(public.sale_draft_close((select id from ids where n = 1), 'discarded'), 'descartar');
select is_empty($$ select * from public.sale_drafts_open() $$, 'descartada sai da lista');
select ok(not public.sale_draft_close((select id from ids where n = 1), 'done'), 'já fechada não volta a fechar');
reset role;

-- Fichas juntas: a venda guardada da repetida passa para a que fica.
select pg_temp.act_as('a3290000-0000-0000-0000-000000000001');
set local role authenticated;
select public.sale_draft_save('c3290000-0000-0000-0000-00000000000b', '[{"kind":"other","label":"Bola","amount":"9"}]');
reset role;
update public.clients set is_active = false, merged_into = 'c3290000-0000-0000-0000-00000000000a'
 where id = 'c3290000-0000-0000-0000-00000000000b';
select is((select client_id from public.sale_drafts where state = 'open' and total_cents = 900),
  'c3290000-0000-0000-0000-00000000000a'::uuid, 'passa para a ficha que fica');

select * from finish();

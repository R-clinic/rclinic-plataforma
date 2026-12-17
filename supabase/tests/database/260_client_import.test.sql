-- Migração do Zappy: importar clientes. Só o administrador (clients.import); o n.º do
-- Zappy repetido é saltado (repetir a importação não cria fichas a dobrar); cada ficha
-- fica ligada à importação; a última vinda do Zappy conta para o estado na lista e passa
-- para a ficha que fica ao juntar.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email) values
  ('a2600000-0000-0000-0000-000000000001', 'adm@imp.pt'),
  ('a2600000-0000-0000-0000-000000000002', 'rec@imp.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('52600000-0000-0000-0000-000000000001', 'a2600000-0000-0000-0000-000000000001', 'Adm Imp', 'AdmImp', 'adm@imp.pt', 'admin'),
  ('52600000-0000-0000-0000-000000000002', 'a2600000-0000-0000-0000-000000000002', 'Rec Imp', 'RecImp', 'rec@imp.pt', 'reception');
insert into public.clients (full_name, legacy_ref) values ('Já Existia Imp', 'ZIMP-1');

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

-- A receção não importa.
select pg_temp.act_as('a2600000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ select public.client_import_start(3) $$, '42501', null, 'a receção não começa importações');
select throws_ok($$ select public.clients_import(gen_random_uuid(), '[]') $$, '42501', null, 'a receção não importa');
select is_empty($$ select 1 from public.client_imports $$, 'a receção não vê as importações');

reset role;
select pg_temp.act_as('a2600000-0000-0000-0000-000000000001');
set local role authenticated;
create temp table imp as select public.client_import_start(4) as id;
grant select on imp to authenticated;
create temp table r1 as
select public.clients_import((select id from imp), jsonb_build_array(
  jsonb_build_object('full_name', 'Ana Importada', 'legacy_ref', 'ZIMP-2', 'phone_e164', '+351912000111',
                     'email', 'ANA@imp.pt', 'birth_date', '1980-05-02', 'legacy_last_visit', current_date - 30),
  jsonb_build_object('full_name', 'Bruno Perdido', 'legacy_ref', 'ZIMP-3', 'legacy_last_visit', current_date - 400),
  jsonb_build_object('full_name', 'Ana Outra Vez', 'legacy_ref', 'ZIMP-2'),
  jsonb_build_object('full_name', 'Velho Imp', 'legacy_ref', 'ZIMP-1'),
  jsonb_build_object('full_name', 'Sem Numero Imp')
)) as res;

select is((select (res ->> 'created')::int from r1), 3, 'cria as fichas novas');
select is((select res -> 'skipped_refs' from r1), '["ZIMP-2", "ZIMP-1"]'::jsonb,
  'salta o n.º repetido no ficheiro e o que já existia');
select is((select count(*)::int from public.clients where import_id = (select id from imp)), 3,
  'as fichas ficam ligadas à importação');
reset role;
select is((select email from public.clients where legacy_ref = 'ZIMP-2'), 'ana@imp.pt', 'email em minúsculas');
set local role authenticated;

-- Repetir a importação não cria nada a dobrar.
select is((public.clients_import((select id from imp),
  jsonb_build_array(jsonb_build_object('full_name', 'Bruno Perdido', 'legacy_ref', 'ZIMP-3'))) ->> 'created')::int,
  0, 'repetir não cria fichas a dobrar');

-- Estado na lista: a última vinda do Zappy conta.
select is((select status from public.clients_overview('Ana Importada')), 'active', 'veio há 30 dias (Zappy) → ativo');
select is((select status from public.clients_overview('Bruno Perdido')), 'lost', 'veio há 400 dias (Zappy) → perdido');

-- Juntar fichas: a que fica guarda a vinda mais recente.
select public.client_merge(
  (select id from public.clients where legacy_ref = 'ZIMP-3'),
  (select id from public.clients where legacy_ref = 'ZIMP-2'));
reset role;
select is((select legacy_last_visit from public.clients where legacy_ref = 'ZIMP-3'), current_date - 30,
  'ao juntar, fica a última vinda mais recente');

set local role authenticated;
select throws_ok($$ select public.clients_import(gen_random_uuid(), '[]') $$, '22023', null,
  'importação desconhecida');

select * from finish();
rollback;

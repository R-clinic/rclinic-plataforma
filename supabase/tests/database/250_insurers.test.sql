-- Seguros e subsistemas: lista só pela equipa (muda com catalog.manage), seguros do
-- cliente (lê clients.view, muda clients.manage, nada se apaga), código do serviço,
-- e ao juntar fichas os seguros passam para a ficha que fica.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id, email) values
  ('a2500000-0000-0000-0000-000000000001', 'adm@seg.pt'),
  ('a2500000-0000-0000-0000-000000000002', 'rec@seg.pt'),
  ('a2500000-0000-0000-0000-000000000003', 'pro@seg.pt'),
  ('a2500000-0000-0000-0000-000000000004', 'cliente@seg.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('52500000-0000-0000-0000-000000000001', 'a2500000-0000-0000-0000-000000000001', 'Adm Seg', 'AdmSeg', 'adm@seg.pt', 'admin'),
  ('52500000-0000-0000-0000-000000000002', 'a2500000-0000-0000-0000-000000000002', 'Rec Seg', 'RecSeg', 'rec@seg.pt', 'reception'),
  ('52500000-0000-0000-0000-000000000003', 'a2500000-0000-0000-0000-000000000003', 'Pro Seg', 'ProSeg', 'pro@seg.pt', 'clinician_readonly');
insert into public.clients (id, full_name, user_id) values
  ('c2500000-0000-0000-0000-00000000000a', 'Rui Seguro', 'a2500000-0000-0000-0000-000000000004'),
  ('c2500000-0000-0000-0000-00000000000b', 'Rui Seguro (repetido)', null);

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

-- A receção não muda a lista de entidades; o administrador sim.
select pg_temp.act_as('a2500000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ insert into public.insurers (name) values ('Médis') $$,
  '42501', null, 'a receção não cria entidades');

reset role;
select pg_temp.act_as('a2500000-0000-0000-0000-000000000001');
set local role authenticated;
insert into public.insurers (id, name, kind) values
  ('15500000-0000-0000-0000-000000000001', 'Médis', 'insurer'),
  ('15500000-0000-0000-0000-000000000002', 'ADSE', 'subsystem');
select throws_ok($$ insert into public.insurers (name) values (' médis ') $$,
  '23505', null, 'nomes repetidos (sem contar maiúsculas/espaços) não');
select is((select count(*)::int from public.insurers where name in ('Médis', 'ADSE')), 2, 'o administrador cria entidades');
delete from public.insurers where id = '15500000-0000-0000-0000-000000000002';
select is((select count(*)::int from public.insurers where id = '15500000-0000-0000-0000-000000000002'), 1,
  'entidades não se apagam (desativam-se)');

-- Código do serviço para os seguros: até 20 caracteres.
reset role;
select throws_ok($$ insert into public.services (discipline_id, name, duration_min, insurance_code)
                    values ('physio', 'Fisio Seg X', 60, '123456789012345678901') $$,
  '23514', null, 'código do serviço com mais de 20 caracteres não');

-- A receção acrescenta o seguro ao cliente.
select pg_temp.act_as('a2500000-0000-0000-0000-000000000002');
set local role authenticated;
insert into public.client_insurances (id, client_id, insurer_id, member_number) values
  ('1c500000-0000-0000-0000-000000000001', 'c2500000-0000-0000-0000-00000000000b',
   '15500000-0000-0000-0000-000000000001', '123456');
select is((select created_by from public.client_insurances where id = '1c500000-0000-0000-0000-000000000001'),
  '52500000-0000-0000-0000-000000000002'::uuid, 'fica quem acrescentou');
delete from public.client_insurances where id = '1c500000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.client_insurances where id = '1c500000-0000-0000-0000-000000000001'), 1,
  'seguros do cliente não se apagam');

-- Só consulta: vê, não muda.
reset role;
select pg_temp.act_as('a2500000-0000-0000-0000-000000000003');
set local role authenticated;
select is((select count(*)::int from public.client_insurances), 1, 'quem vê clientes vê os seguros');
select throws_ok($$ insert into public.client_insurances (client_id, insurer_id)
                    values ('c2500000-0000-0000-0000-00000000000a', '15500000-0000-0000-0000-000000000001') $$,
  '42501', null, 'sem clients.manage não acrescenta');

-- O cliente (portal) não lê nada disto diretamente.
reset role;
select pg_temp.act_as('a2500000-0000-0000-0000-000000000004');
set local role authenticated;
select is((select count(*)::int from public.client_insurances), 0, 'o cliente não lê a tabela');
select is((select count(*)::int from public.insurers), 0, 'nem a lista de entidades');

-- Juntar fichas: o seguro passa para a ficha que fica.
reset role;
select pg_temp.act_as('a2500000-0000-0000-0000-000000000001');
set local role authenticated;
select is((public.client_merge_preview('c2500000-0000-0000-0000-00000000000a', 'c2500000-0000-0000-0000-00000000000b'))
            -> 'counts' ->> 'insurances', '1', 'a pré-visualização conta os seguros');
select public.client_merge('c2500000-0000-0000-0000-00000000000a', 'c2500000-0000-0000-0000-00000000000b');
select is((select client_id from public.client_insurances where id = '1c500000-0000-0000-0000-000000000001'),
  'c2500000-0000-0000-0000-00000000000a'::uuid, 'o seguro passou para a ficha que fica');

reset role;
select * from finish();
rollback;

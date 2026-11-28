-- Níveis de acesso: contactos dos clientes só com `clients.contacts`,
-- novos perfis e portal só com profissionais que aceitam marcações online.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

insert into auth.users (id, email) values
  ('a1150000-0000-0000-0000-000000000001', 'rec@nivel.pt'),
  ('a1150000-0000-0000-0000-000000000002', 'semcont@nivel.pt'),
  ('a1150000-0000-0000-0000-000000000003', 'leitura@nivel.pt'),
  ('a1150000-0000-0000-0000-000000000004', 'gerente@nivel.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('51150000-0000-0000-0000-000000000001', 'a1150000-0000-0000-0000-000000000001', 'Rec N', 'Rec', 'rec@nivel.pt', 'reception_basic'),
  ('51150000-0000-0000-0000-000000000002', 'a1150000-0000-0000-0000-000000000002', 'Sem C', 'SemC', 'semcont@nivel.pt', 'clinician_no_contacts'),
  ('51150000-0000-0000-0000-000000000003', 'a1150000-0000-0000-0000-000000000003', 'Leit N', 'Leit', 'leitura@nivel.pt', 'clinician_readonly'),
  ('51150000-0000-0000-0000-000000000004', 'a1150000-0000-0000-0000-000000000004', 'Ger N', 'Ger', 'gerente@nivel.pt', 'manager');
insert into public.clients (id, full_name, phone_e164, email, nif) values
  ('c1150000-0000-0000-0000-000000000001', 'Cliente Nível', '+351911150001', 'cn@nivel.pt', '123456789');

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

-- Perfis
select ok((select count(*) = 8 from public.roles), 'oito níveis de acesso');
select ok(not exists (select 1 from public.role_permissions
                       where role_id = 'manager' and permission_code in ('staff.manage', 'audit.view', 'hr.sensitive')),
  'gerente não gere a equipa, nem vê auditoria nem comprovativos');
select ok(not exists (select 1 from public.role_permissions
                       where role_id = 'clinician_readonly'
                         and permission_code in ('agenda.manage_own', 'clients.manage', 'clients.contacts')),
  'só consulta: não marca, não edita, não vê contactos');
select ok((select count(*) from public.permissions)
          = (select count(*) from public.role_permissions where role_id = 'admin'),
  'administrador continua com todas as permissões');

-- Leitura direta da tabela: telefone e email fechados para toda a equipa.
select ok(not has_column_privilege('authenticated', 'public.clients', 'phone_e164', 'select'), 'telefone fechado');
select ok(not has_column_privilege('authenticated', 'public.clients', 'email', 'select'), 'email fechado');
select ok(has_column_privilege('authenticated', 'public.clients', 'full_name', 'select'), 'nome aberto (o RLS decide)');

-- Receção (com contactos)
select pg_temp.act_as('a1150000-0000-0000-0000-000000000001');
set local role authenticated;
select is((select phone_e164 from public.client_contacts(array['c1150000-0000-0000-0000-000000000001'::uuid])),
  '+351911150001', 'receção vê o telefone');
select is((select count(*)::int from public.client_ids_by_contact('+351911150001', null)), 1,
  'receção procura pelo telefone');
select is((select email from public.client_duplicates(null, 'CN@nivel.pt', null, null)), 'cn@nivel.pt',
  'duplicado pelo email, com o email');
select throws_ok($$ select phone_e164 from public.clients $$, '42501', null,
  'mesmo a receção não lê o telefone diretamente da tabela');
reset role;

-- Profissional sem contactos
select pg_temp.act_as('a1150000-0000-0000-0000-000000000002');
set local role authenticated;
select is((select count(*)::int from public.clients where id = 'c1150000-0000-0000-0000-000000000001'), 1,
  'vê a ficha (nome)');
select is_empty($$ select * from public.client_contacts(array['c1150000-0000-0000-0000-000000000001'::uuid]) $$,
  'não recebe contactos');
select is_empty($$ select * from public.client_ids_by_contact('+351911150001', 'nivel') $$,
  'não procura por contactos');
select results_eq(
  $$ select full_name, phone_e164, email, matched from public.client_duplicates('+351911150001', null, null, null) $$,
  $$ values ('Cliente Nível'::text, null::text, null::text, array['phone']::text[]) $$,
  'duplicado avisa com o nome, sem os contactos');
reset role;

-- Gerente pode mudar o nome mas um perfil sem contactos não muda o telefone.
insert into public.staff_permission_overrides (staff_id, permission_code, granted) values
  ('51150000-0000-0000-0000-000000000002', 'clients.manage', true);
select pg_temp.act_as('a1150000-0000-0000-0000-000000000002');
set local role authenticated;
select lives_ok($$ update public.clients set agenda_note = 'nota' where id = 'c1150000-0000-0000-0000-000000000001' $$,
  'sem contactos: edita outros campos');
select throws_ok($$ update public.clients set phone_e164 = '+351911150099' where id = 'c1150000-0000-0000-0000-000000000001' $$,
  '42501', null, 'sem contactos: não muda o telefone');
reset role;

-- Portal: só quem aceita marcações online.
insert into auth.users (id, email, email_confirmed_at) values
  ('a1150000-0000-0000-0000-000000000009', 'cli@nivel.pt', now());
update public.clients set user_id = 'a1150000-0000-0000-0000-000000000009'
 where id = 'c1150000-0000-0000-0000-000000000001';
update public.portal_settings set is_open = true;
insert into public.services (id, discipline_id, name, duration_min, online_booking) values
  ('5e115000-0000-0000-0000-000000000001', 'physio', 'Serv Nível', 45, 'everyone');
insert into public.staff_services (staff_id, service_id) values
  ('51150000-0000-0000-0000-000000000002', '5e115000-0000-0000-0000-000000000001'),
  ('51150000-0000-0000-0000-000000000003', '5e115000-0000-0000-0000-000000000001');
update public.staff_members set has_agenda = true, online_booking = true
 where id in ('51150000-0000-0000-0000-000000000002', '51150000-0000-0000-0000-000000000003');
update public.staff_members set online_booking = false where id = '51150000-0000-0000-0000-000000000003';
select pg_temp.act_as('a1150000-0000-0000-0000-000000000009');
set local role authenticated;
select is((select jsonb_array_length(staff) from public.portal_services()
            where id = '5e115000-0000-0000-0000-000000000001'), 1,
  'portal só oferece quem aceita marcações online');
select is((select staff->0->>'name' from public.portal_services()
            where id = '5e115000-0000-0000-0000-000000000001'), 'SemC', 'é o profissional certo');
reset role;

select ok(exists (select 1 from public.staff_members where id = '51150000-0000-0000-0000-000000000004'
                   and agenda_sort = 0), 'ordem na agenda começa em 0');

select * from finish();
rollback;

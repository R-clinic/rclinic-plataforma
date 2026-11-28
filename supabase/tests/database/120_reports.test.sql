-- Relatórios: só com `reports.view` (administrador); números certos por estado.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email) values
  ('a1200000-0000-0000-0000-000000000001', 'adm@rel.pt'),
  ('a1200000-0000-0000-0000-000000000002', 'rec@rel.pt'),
  ('a1200000-0000-0000-0000-000000000003', 'ger@rel.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('51200000-0000-0000-0000-000000000001', 'a1200000-0000-0000-0000-000000000001', 'Adm Rel', 'AdmRel', 'adm@rel.pt', 'admin'),
  ('51200000-0000-0000-0000-000000000002', 'a1200000-0000-0000-0000-000000000002', 'Rec Rel', 'RecRel', 'rec@rel.pt', 'reception'),
  ('51200000-0000-0000-0000-000000000003', 'a1200000-0000-0000-0000-000000000003', 'Ger Rel', 'GerRel', 'ger@rel.pt', 'manager'),
  ('51200000-0000-0000-0000-000000000009', null, 'Pro Rel', 'ProRel', 'pro@rel.pt', 'clinician');
insert into public.services (id, discipline_id, name, duration_min, price_cents) values
  ('5e120000-0000-0000-0000-000000000001', 'physio', 'Fisio Rel', 60, 4000);
insert into public.staff_services (staff_id, service_id) values
  ('51200000-0000-0000-0000-000000000009', '5e120000-0000-0000-0000-000000000001');
insert into public.clients (id, full_name) values
  ('c1200000-0000-0000-0000-000000000001', 'Cliente Rel');

-- Três marcações num dia antigo (2031-03-04): realizada, falta e cancelada a tempo.
insert into public.appointments (client_id, service_id, staff_id, starts_at, ends_at, status, price_cents,
                                 discount_cents, allow_outside_hours, allow_overlap, source)
values
  ('c1200000-0000-0000-0000-000000000001', '5e120000-0000-0000-0000-000000000001', '51200000-0000-0000-0000-000000000009',
   '2031-03-04 09:00 Europe/Lisbon', '2031-03-04 10:00 Europe/Lisbon', 'completed', 4000, 500, true, true, 'staff'),
  ('c1200000-0000-0000-0000-000000000001', '5e120000-0000-0000-0000-000000000001', '51200000-0000-0000-0000-000000000009',
   '2031-03-04 11:00 Europe/Lisbon', '2031-03-04 12:00 Europe/Lisbon', 'no_show', 4000, 0, true, false, 'portal'),
  ('c1200000-0000-0000-0000-000000000001', '5e120000-0000-0000-0000-000000000001', '51200000-0000-0000-0000-000000000009',
   '2031-03-04 14:00 Europe/Lisbon', '2031-03-04 15:00 Europe/Lisbon', 'cancelled_on_time', 4000, 0, true, true, 'staff');

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

select ok(not exists (select 1 from public.role_permissions
                       where permission_code = 'reports.view' and role_id <> 'admin'),
  'só o administrador vê os relatórios por omissão');

select pg_temp.act_as('a1200000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ select public.report_activity('2031-03-01', '2031-03-31') $$, '42501', null, 'receção não vê');
reset role;
select pg_temp.act_as('a1200000-0000-0000-0000-000000000003');
set local role authenticated;
select throws_ok($$ select public.report_activity('2031-03-01', '2031-03-31') $$, '42501', null, 'gerente não vê');
reset role;

select pg_temp.act_as('a1200000-0000-0000-0000-000000000001');
set local role authenticated;
select throws_ok($$ select public.report_activity('2031-03-31', '2031-03-01') $$, '23514', null, 'período ao contrário');
create temp table r as select public.report_activity('2031-03-01', '2031-03-31') as j;
select is((select sum((x->>'n')::int) from r, jsonb_array_elements(j->'appointments') x), 3::bigint,
  'três marcações');
select is((select (x->>'value_cents')::int from r, jsonb_array_elements(j->'appointments') x
            where x->>'status' = 'completed'), 3500, 'valor da realizada com desconto');
select is((select (x->>'n')::int from r, jsonb_array_elements(j->'appointments') x
            where x->>'status' = 'no_show' and x->>'source' = 'portal'), 1, 'falta de uma marcação online');
select is((select (x->>'value_cents')::int from r, jsonb_array_elements(j->'days') x
            where x->>'day' = '2031-03-04'), 3500, 'por dia: só o valor das realizadas');
select is((select (x->>'n')::int from r, jsonb_array_elements(j->'days') x
            where x->>'day' = '2031-03-04'), 2, 'por dia: sem as canceladas');
reset role;

select * from finish();
rollback;

-- Descontos calculados na BD; simulador só para quem gere o catálogo.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email) values
  ('a1250000-0000-0000-0000-000000000001', 'adm@desc.pt'),
  ('a1250000-0000-0000-0000-000000000002', 'rec@desc.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('51250000-0000-0000-0000-000000000001', 'a1250000-0000-0000-0000-000000000001', 'Adm Desc', 'AdmD', 'adm@desc.pt', 'admin'),
  ('51250000-0000-0000-0000-000000000002', 'a1250000-0000-0000-0000-000000000002', 'Rec Desc', 'RecD', 'rec@desc.pt', 'reception'),
  ('51250000-0000-0000-0000-000000000009', null, 'Pro Desc', 'ProD', 'pro@desc.pt', 'clinician');
insert into public.services (id, discipline_id, name, duration_min, price_cents, online_booking) values
  ('5e125000-0000-0000-0000-000000000001', 'physio', 'Fisio Desc', 60, 4000, 'everyone'),
  ('5e125000-0000-0000-0000-000000000002', 'physio', 'Só equipa', 60, 4000, 'staff_only');
insert into public.staff_services (staff_id, service_id) values
  ('51250000-0000-0000-0000-000000000009', '5e125000-0000-0000-0000-000000000001');
insert into public.clients (id, full_name) values ('c1250000-0000-0000-0000-000000000001', 'Cliente Desc');
insert into public.discounts (id, name, percent, amount_cents, starts_on, ends_on, discipline_id) values
  ('d1250000-0000-0000-0000-000000000001', 'Estudante', 10, null, null, null, null),
  ('d1250000-0000-0000-0000-000000000002', 'Cinco euros', null, 500, null, null, null),
  ('d1250000-0000-0000-0000-000000000003', 'Promo março', 50, null, '2031-03-01', '2031-03-31', null),
  ('d1250000-0000-0000-0000-000000000004', 'Só nutrição', 20, null, null, null, 'nutrition');

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;
create function pg_temp.book(p_hour int, p_discount uuid)
returns uuid language sql as $$
  insert into public.appointments (client_id, service_id, staff_id, starts_at, ends_at, price_cents,
                                   discount_id, allow_outside_hours, allow_overlap)
  values ('c1250000-0000-0000-0000-000000000001', '5e125000-0000-0000-0000-000000000001',
          '51250000-0000-0000-0000-000000000009',
          ('2031-04-07 ' || p_hour || ':00')::timestamp at time zone 'Europe/Lisbon',
          ('2031-04-07 ' || p_hour || ':59')::timestamp at time zone 'Europe/Lisbon',
          4000, p_discount, true, true)
  returning id;
$$;
grant execute on function pg_temp.book(int, uuid) to authenticated;

select pg_temp.act_as('a1250000-0000-0000-0000-000000000002');
set local role authenticated;
select pg_temp.book(9, 'd1250000-0000-0000-0000-000000000001');
select pg_temp.book(10, 'd1250000-0000-0000-0000-000000000002');
select is((select discount_cents from public.appointments
            where discount_id = 'd1250000-0000-0000-0000-000000000001'), 400, '10 % de 40 € = 4 €');
select is((select discount_cents from public.appointments
            where discount_id = 'd1250000-0000-0000-0000-000000000002'), 500, 'valor fixo de 5 €');
select throws_ok($$ select pg_temp.book(11, 'd1250000-0000-0000-0000-000000000003') $$, '23514', null,
  'promoção fora das datas não se aplica');
select throws_ok($$ select pg_temp.book(12, 'd1250000-0000-0000-0000-000000000004') $$, '23514', null,
  'desconto de outra especialidade');
select is((select count(*)::int from public.discounts), 4, 'a receção vê os descontos');
select throws_ok($$ insert into public.discounts (name, percent) values ('Novo', 5) $$, '42501', null,
  'a receção não cria descontos');
-- Tirar o desconto repõe o valor.
update public.appointments set discount_id = null
 where client_id = 'c1250000-0000-0000-0000-000000000001' and discount_cents = 400;
select is((select count(*)::int from public.appointments
            where client_id = 'c1250000-0000-0000-0000-000000000001' and discount_cents = 0), 1,
  'sem desconto: 0 €');
select is_empty($$ select * from public.portal_preview_services() $$, 'receção não usa o simulador');
reset role;

select pg_temp.act_as('a1250000-0000-0000-0000-000000000001');
set local role authenticated;
select lives_ok($$ insert into public.discounts (name, amount_cents) values ('Família', 300) $$,
  'o administrador cria descontos');
select ok(exists (select 1 from public.portal_preview_services() where name = 'Fisio Desc'),
  'simulador mostra o serviço online');
select ok(not exists (select 1 from public.portal_preview_services() where name = 'Só equipa'),
  'simulador não mostra serviços só da equipa');
select lives_ok($$ select * from public.portal_preview_slots('5e125000-0000-0000-0000-000000000001', null, current_date + 1) $$,
  'simulador calcula horas livres');
reset role;

select * from finish();
rollback;

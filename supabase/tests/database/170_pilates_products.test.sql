-- Pilates: artigos do preçário, pagamentos ligados ao artigo e mensalidade que nasce
-- dos lugares fixos (cria-se sozinha, muda com confirmação, termina ao sair).
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

insert into auth.users (id, email, email_confirmed_at) values
  ('a1700000-0000-0000-0000-000000000001', 'adm@pp.pt', now()),
  ('a1700000-0000-0000-0000-000000000002', 'rec@pp.pt', now()),
  ('a1700000-0000-0000-0000-000000000003', 'fis@pp.pt', now());
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('51700000-0000-0000-0000-000000000001', 'a1700000-0000-0000-0000-000000000001', 'Adm PP', 'AdmPP', 'adm@pp.pt', 'admin'),
  ('51700000-0000-0000-0000-000000000002', 'a1700000-0000-0000-0000-000000000002', 'Rec PP', 'RecPP', 'rec@pp.pt', 'reception'),
  ('51700000-0000-0000-0000-000000000003', 'a1700000-0000-0000-0000-000000000003', 'Fis PP', 'FisPP', 'fis@pp.pt', 'clinician'),
  ('51700000-0000-0000-0000-000000000004', null, 'Inst PP', 'InstPP', 'inst@pp.pt', 'pilates_instructor');
insert into public.services (id, discipline_id, name, duration_min, price_cents) values
  ('5e170000-0000-0000-0000-000000000001', 'pilates', 'Pilates PP', 50, 0);
insert into public.staff_services (staff_id, service_id) values
  ('51700000-0000-0000-0000-000000000004', '5e170000-0000-0000-0000-000000000001') on conflict do nothing;
insert into public.resources (id, name, type, capacity) values
  ('4e170000-0000-0000-0000-000000000001', 'Estúdio PP', 'studio', 8);
insert into public.clients (id, full_name) values
  ('c1700000-0000-0000-0000-000000000001', 'Aluna Fixa'),
  ('c1700000-0000-0000-0000-000000000002', 'Outro Cliente');
insert into public.class_templates (id, name, service_id, staff_id, resource_id, weekday, start_time, duration_min, capacity) values
  ('ce170000-0000-0000-0000-000000000001', 'Seg 10h', '5e170000-0000-0000-0000-000000000001',
   '51700000-0000-0000-0000-000000000004', '4e170000-0000-0000-0000-000000000001', 1, '10:00', 50, 6),
  ('ce170000-0000-0000-0000-000000000002', 'Qua 10h', '5e170000-0000-0000-0000-000000000001',
   '51700000-0000-0000-0000-000000000004', '4e170000-0000-0000-0000-000000000001', 3, '10:00', 50, 6);

create temp table d as
select (now() at time zone 'Europe/Lisbon')::date as today,
       (date_trunc('month', now() at time zone 'Europe/Lisbon') + interval '1 month')::date as next1;
grant select on d to authenticated;

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

-- 1. Preçário com preços de exemplo; só quem gere o catálogo muda --------------------
select is((select string_agg(name || '=' || coalesce(price_cents::text, '-'), ', ' order by sort)
             from public.pilates_products),
  'Mensalidade 1×/semana=4000, Mensalidade 2×/semana=6000, Mensalidade 3×/semana=7500, Aula avulsa=1500, Aula experimental=1000, Acerto anual=-',
  'artigos com preços de exemplo');

select pg_temp.act_as('a1700000-0000-0000-0000-000000000003');
set local role authenticated;
update public.pilates_products set price_cents = 1 where kind = 'single';
reset role;
select is((select price_cents from public.pilates_products where kind = 'single' and is_active), 1500,
  'fisioterapeuta não muda preços');

select pg_temp.act_as('a1700000-0000-0000-0000-000000000001');
set local role authenticated;
select throws_ok($$ insert into public.pilates_products (kind, classes_per_week, name, price_cents)
                     values ('monthly', 2, 'Outra 2×', 5000) $$,
  '23505', null, 'só um preço ativo por frequência');
select throws_ok($$ insert into public.pilates_products (kind, name, price_cents) values ('monthly', 'Sem vezes', 5000) $$,
  '23514', null, 'mensalidade sem vezes por semana não entra');
reset role;

-- 2. Primeiro lugar fixo → mensalidade criada sozinha ---------------------------------
select pg_temp.act_as('a1700000-0000-0000-0000-000000000002');
set local role authenticated;
select lives_ok($$ select public.pilates_add_membership('ce170000-0000-0000-0000-000000000001',
                   'c1700000-0000-0000-0000-000000000001', (select today from d)) $$, 'lugar fixo criado');
select is((select classes_per_week || '×/' || monthly_price_cents || '/' || (starts_on = (select today from d))
             from public.pilates_plans where client_id = 'c1700000-0000-0000-0000-000000000001'),
  '1×/4000/true', 'mensalidade 1×/semana com o preço da tabela, a partir do lugar fixo');
select is((select p.name from public.pilates_plans pl join public.pilates_products p on p.id = pl.product_id
            where pl.client_id = 'c1700000-0000-0000-0000-000000000001'),
  'Mensalidade 1×/semana', 'ligada ao artigo');

-- 3. Segundo lugar → a app propõe 2×/semana a partir do mês seguinte -----------------
select public.pilates_add_membership('ce170000-0000-0000-0000-000000000002',
       'c1700000-0000-0000-0000-000000000001', (select today from d));
select is((select count(*)::int from public.pilates_plans where client_id = 'c1700000-0000-0000-0000-000000000001'),
  1, 'o segundo lugar não muda a mensalidade sozinho');
select results_eq(
  $$ select spots, plan_classes, product_name, product_price_cents, suggest_from, action
       from public.pilates_plan_check('c1700000-0000-0000-0000-000000000001') $$,
  $$ select 2, 1::smallint, 'Mensalidade 2×/semana'::text, 6000, (select next1 from d), 'change'::text $$,
  'propõe mudar para 2×/semana no dia 1 do mês seguinte');

select throws_ok($$ select public.pilates_plan_set('c1700000-0000-0000-0000-000000000001',
                     (select id from public.pilates_products where classes_per_week = 2 and is_active),
                     5500, null, (select next1 from d)) $$,
  '23514', 'Preço diferente da tabela: escreve o motivo do preço especial.', 'preço especial sem motivo não dá');
select lives_ok($$ select public.pilates_plan_set('c1700000-0000-0000-0000-000000000001',
                   (select id from public.pilates_products where classes_per_week = 2 and is_active),
                   5500, 'Família', (select next1 from d)) $$, 'preço especial com motivo');
select results_eq(
  $$ select classes_per_week, monthly_price_cents, starts_on, ends_on, price_reason
       from public.pilates_plans where client_id = 'c1700000-0000-0000-0000-000000000001' order by starts_on $$,
  $$ values (1::smallint, 4000, (select today from d), (select next1 - 1 from d), null::text),
            (2::smallint, 5500, (select next1 from d), null::date, 'Família'::text) $$,
  'a de 1× termina no fim do mês; a de 2× começa no dia 1');
select is((select action from public.pilates_plan_check('c1700000-0000-0000-0000-000000000001')), 'none',
  'depois de mudar, nada a propor');

-- 4. Pagamentos ligados ao artigo --------------------------------------------------------
insert into public.manual_payments (id, client_id, kind, plan_id, period_month, amount_cents, method, item_name)
select '9a170000-0000-0000-0000-000000000001', 'c1700000-0000-0000-0000-000000000001', 'pilates_monthly',
       id, starts_on, 5500, 'cash', 'Nome inventado'
  from public.pilates_plans where client_id = 'c1700000-0000-0000-0000-000000000001' and classes_per_week = 2;
select is((select item_name from public.manual_payments where id = '9a170000-0000-0000-0000-000000000001'),
  'Mensalidade 2×/semana', 'o nome do artigo vem do preçário (não do que se escreve)');
reset role;
select is((select private.payment_json(p) ->> 'item_name' from public.manual_payments p
            where id = '9a170000-0000-0000-0000-000000000001'),
  'Mensalidade 2×/semana', 'a Caixa recebe o nome do artigo');
select is((select private.invoice_state('9a170000-0000-0000-0000-000000000001')), 'pending',
  'fica Por faturar');
select pg_temp.act_as('a1700000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ insert into public.manual_payments (client_id, kind, plan_id, period_month, amount_cents, method)
                     select 'c1700000-0000-0000-0000-000000000002', 'pilates_monthly', id, starts_on, 4000, 'cash'
                       from public.pilates_plans where client_id = 'c1700000-0000-0000-0000-000000000001'
                        and classes_per_week = 1 $$,
  '23514', null, 'não se paga a mensalidade de outro cliente');
select throws_ok($$ insert into public.manual_payments (client_id, kind, pilates_product_id, amount_cents, method)
                     values ('c1700000-0000-0000-0000-000000000002', 'pilates_monthly',
                             (select id from public.pilates_products where kind = 'single' and is_active), 1500, 'cash') $$,
  '23514', null, 'artigo de outro tipo não entra');
insert into public.manual_payments (id, client_id, kind, pilates_product_id, amount_cents, method)
values ('9a170000-0000-0000-0000-000000000002', 'c1700000-0000-0000-0000-000000000002', 'pilates_single',
        (select id from public.pilates_products where kind = 'trial' and is_active), 1000, 'mbway');
select is((select item_name from public.manual_payments where id = '9a170000-0000-0000-0000-000000000002'),
  'Aula experimental', 'aula experimental registada com o artigo');

-- 5. Deixa os dois lugares → a de 1× termina no fim do mês e a de 2× (por começar) anula-se
select public.pilates_end_membership(m.id, (select today from d))
  from public.class_memberships m where m.client_id = 'c1700000-0000-0000-0000-000000000001'
   and m.template_id = 'ce170000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.pilates_plans
            where client_id = 'c1700000-0000-0000-0000-000000000001' and cancelled_at is null),
  2, 'ainda tem um lugar: as mensalidades ficam');
select public.pilates_end_membership(m.id, (select today from d))
  from public.class_memberships m where m.client_id = 'c1700000-0000-0000-0000-000000000001'
   and m.template_id = 'ce170000-0000-0000-0000-000000000002';
select is((select ends_on from public.pilates_plans
            where client_id = 'c1700000-0000-0000-0000-000000000001' and classes_per_week = 1),
  (select next1 - 1 from d), 'sem lugares: a mensalidade termina no fim do mês');
select is((select cancelled_at is null from public.pilates_plans
            where client_id = 'c1700000-0000-0000-0000-000000000001' and classes_per_week = 2),
  true, 'a de 2× já paga não se anula sozinha (a receção decide)');

-- Mudança marcada e ainda por pagar: anula-se quando sai.
select public.pilates_add_membership('ce170000-0000-0000-0000-000000000001',
       'c1700000-0000-0000-0000-000000000002', (select today from d));
select public.pilates_plan_set('c1700000-0000-0000-0000-000000000002',
       (select id from public.pilates_products where classes_per_week = 2 and is_active),
       6000, null, (select next1 from d));
select public.pilates_end_membership(m.id, (select today from d))
  from public.class_memberships m where m.client_id = 'c1700000-0000-0000-0000-000000000002';
select results_eq(
  $$ select classes_per_week, cancelled_at is not null from public.pilates_plans
      where client_id = 'c1700000-0000-0000-0000-000000000002' order by starts_on $$,
  $$ values (1::smallint, false), (2::smallint, true) $$,
  'sai antes da mudança: a mensalidade marcada para o mês seguinte é anulada');
reset role;

-- 6. Quem não trata do Pilates não vê nem muda mensalidades ----------------------------
select pg_temp.act_as('a1700000-0000-0000-0000-000000000003');
set local role authenticated;
select throws_ok($$ select * from public.pilates_plan_check('c1700000-0000-0000-0000-000000000001') $$,
  '42501', null, 'fisioterapeuta não vê a proposta');
select throws_ok($$ select public.pilates_plan_set('c1700000-0000-0000-0000-000000000002',
                     (select id from public.pilates_products where classes_per_week = 1 and is_active),
                     4000, null, current_date) $$,
  '42501', null, 'fisioterapeuta não cria mensalidades');
reset role;

select * from finish();
rollback;

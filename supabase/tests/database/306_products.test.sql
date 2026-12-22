-- Produtos com stock: artigos com IVA escolhido, entradas e acertos (só de acrescentar),
-- venda na Caixa da agenda (o stock baixa; anular devolve) e opção de recusar sem stock.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

insert into auth.users (id, email) values
  ('a3060000-0000-0000-0000-000000000001', 'rec@produtos.pt'),
  ('a3060000-0000-0000-0000-000000000002', 'pro@produtos.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('53060000-0000-0000-0000-000000000001', 'a3060000-0000-0000-0000-000000000001', 'Rec Produtos', 'RP', 'rec@produtos.pt', 'manager'),
  ('53060000-0000-0000-0000-000000000002', 'a3060000-0000-0000-0000-000000000002', 'Pro Produtos', 'PP', 'pro@produtos.pt', 'clinician');
insert into public.clients (id, full_name) values ('c3060000-0000-0000-0000-000000000001', 'Cliente Produtos');

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;
create function pg_temp.stock(p uuid) returns integer language sql as $$
  select stock from public.products_stock() where id = p;
$$;
grant execute on function pg_temp.stock(uuid) to authenticated;
create table pg_temp.r (k text primary key, v jsonb);
grant all on pg_temp.r to authenticated;

-- 1. Quem gere os produtos -----------------------------------------------------------------
select pg_temp.act_as('a3060000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ insert into public.products (name, price_cents, vat_percent) values ('Creme X', 1000, 23) $$,
  '42501', null, 'o profissional não cria produtos');
reset role;

select pg_temp.act_as('a3060000-0000-0000-0000-000000000001');
set local role authenticated;
select throws_ok($$ insert into public.products (name, price_cents) values ('Sem IVA', 1000) $$,
  '23514', null, 'tem de escolher o IVA (taxa ou isenção)');
select throws_ok($$ insert into public.products (name, price_cents, vat_percent, exemption_code)
                    values ('Os dois', 1000, 23, 'M07') $$, '23514', null, 'não pode ter taxa e isenção');
select throws_ok($$ insert into public.products (name, price_cents, vat_percent) values ('Taxa errada', 1000, 21) $$,
  '23514', null, 'só taxas de 6, 13 ou 23 %');
insert into public.products (id, name, price_cents, vat_percent, min_stock) values
  ('9d306000-0000-0000-0000-000000000001', 'Creme de massagem', 1250, 23, 2);
insert into public.products (id, name, price_cents, exemption_code) values
  ('9d306000-0000-0000-0000-000000000002', 'Ligadura', 500, 'M07');
select throws_ok($$ insert into public.products (name, price_cents, vat_percent) values ('  creme DE massagem ', 1, 23) $$,
  '23505', null, 'nomes únicos (sem maiúsculas/espaços)');
select is(pg_temp.stock('9d306000-0000-0000-0000-000000000001'), 0, 'começa sem stock');

-- 2. Entradas e acertos ---------------------------------------------------------------------
select lives_ok($$ select public.product_stock_add('9d306000-0000-0000-0000-000000000001', 'in', 5, null, 600) $$,
  'entrada de 5 unidades (com custo)');
select throws_ok($$ select public.product_stock_add('9d306000-0000-0000-0000-000000000001', 'adjust', -1, '') $$,
  '23514', null, 'acerto sem motivo recusa');
select lives_ok($$ select public.product_stock_add('9d306000-0000-0000-0000-000000000001', 'adjust', -1, 'Partiu-se') $$,
  'acerto com motivo');
select throws_ok($$ select public.product_stock_add('9d306000-0000-0000-0000-000000000001', 'in', -3) $$,
  '23514', null, 'entrada negativa recusa');
select is(pg_temp.stock('9d306000-0000-0000-0000-000000000001'), 4, 'stock 4');
reset role;
select throws_ok($$ update public.product_stock_moves set qty = 10 $$, '42501', null, 'movimentos não mudam (nem para o dono da BD)');
set local role authenticated;

-- 3. Venda na Caixa --------------------------------------------------------------------------
select ok(public.sale_context('c3060000-0000-0000-0000-000000000001', null) -> 'products'
          @> '[{"name": "Creme de massagem", "stock": 4, "price_cents": 1250}]'::jsonb,
          'a Caixa vê os produtos e o stock');
insert into pg_temp.r values ('sale', public.sale_checkout('c3060000-0000-0000-0000-000000000001',
  '[{"kind":"product","product_id":"9d306000-0000-0000-0000-000000000001","quantity":3,"amount_cents":3750}]',
  'cash', null, false, null));
select is(pg_temp.stock('9d306000-0000-0000-0000-000000000001'), 1, 'vender 3 baixa o stock para 1');
select is((select (kind::text, product_id, quantity, note) from public.manual_payments
            where id = ((select v from pg_temp.r where k = 'sale') -> 'payments' ->> 0)::uuid),
          ('product'::text, '9d306000-0000-0000-0000-000000000001'::uuid, 3::smallint, 'Creme de massagem × 3'::text),
          'pagamento do produto com a quantidade');
select throws_ok($$ select public.sale_checkout('c3060000-0000-0000-0000-000000000001',
  '[{"kind":"product","product_id":"9d306000-0000-0000-0000-000000000001","quantity":1,"amount_cents":1300}]',
  'cash', null, false, null) $$, '23514', null, 'valor acima do preço recusa');
select throws_ok($$ select public.sale_checkout('c3060000-0000-0000-0000-000000000001',
  '[{"kind":"product","product_id":"9d306000-0000-0000-0000-000000000001","quantity":0,"amount_cents":100}]',
  'cash', null, false, null) $$, '23514', null, 'quantidade 0 recusa');
select throws_ok($$ select public.sale_checkout('c3060000-0000-0000-0000-000000000001',
  '[{"kind":"product","product_id":"9d306000-0000-0000-0000-000000000001","quantity":1,"amount_cents":1250}]',
  'debt', null, false, null) $$, '23514', null, 'produtos não ficam em dívida');

-- Sem stock: por omissão vende na mesma (fica negativo).
select lives_ok($$ select public.sale_checkout('c3060000-0000-0000-0000-000000000001',
  '[{"kind":"product","product_id":"9d306000-0000-0000-0000-000000000001","quantity":2,"amount_cents":2000}]',
  'mbway', null, false, null) $$, 'sem stock vende (com desconto)');
select is(pg_temp.stock('9d306000-0000-0000-0000-000000000001'), -1, 'stock fica negativo');

-- Anular o pagamento devolve ao stock.
select lives_ok(format('select public.payment_void(%L, %L)',
  (select v -> 'payments' ->> 0 from pg_temp.r where k = 'sale'), 'Engano na venda'), 'anula a venda');
select is(pg_temp.stock('9d306000-0000-0000-0000-000000000001'), 2, 'as 3 unidades voltam');

-- Com a opção «não deixar vender sem stock».
update public.stock_settings set block_without_stock = true;
select throws_ok($$ select public.sale_checkout('c3060000-0000-0000-0000-000000000001',
  '[{"kind":"product","product_id":"9d306000-0000-0000-0000-000000000001","quantity":3,"amount_cents":3750}]',
  'cash', null, false, null) $$, '23514', null, 'com a opção ligada recusa sem stock');
reset role;
select is((select count(*)::int from public.product_stock_moves where product_id = '9d306000-0000-0000-0000-000000000001'),
          5, 'entrada, acerto, 2 vendas e 1 anulação');

select * from finish();
rollback;

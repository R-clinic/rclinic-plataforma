-- Área de cliente: pagamentos feitos e faturas-recibo. Só os do próprio cliente, sem anulados, sem notas internas;
-- o PDF só de faturas do Moloni de pagamentos do próprio.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email) values
  ('a3270000-0000-0000-0000-000000000001', 'ana@hist.pt'),
  ('a3270000-0000-0000-0000-000000000002', 'bia@hist.pt');
insert into public.clients (id, full_name, email, user_id) values
  ('c3270000-0000-0000-0000-00000000000a', 'Ana Hist', 'ana@hist.pt', 'a3270000-0000-0000-0000-000000000001'),
  ('c3270000-0000-0000-0000-00000000000b', 'Bia Hist', 'bia@hist.pt', 'a3270000-0000-0000-0000-000000000002');

insert into public.manual_payments (id, client_id, kind, amount_cents, method, paid_on, note) values
  ('93270000-0000-0000-0000-000000000001', 'c3270000-0000-0000-0000-00000000000a', 'other', 3500, 'cash', current_date - 2, 'nota interna da receção'),
  ('93270000-0000-0000-0000-000000000002', 'c3270000-0000-0000-0000-00000000000a', 'other', 1500, 'mbway', current_date - 1, null),
  ('93270000-0000-0000-0000-000000000003', 'c3270000-0000-0000-0000-00000000000a', 'other', 999, 'cash', current_date, null),
  ('93270000-0000-0000-0000-000000000004', 'c3270000-0000-0000-0000-00000000000b', 'other', 4000, 'cash', current_date, null);
update public.manual_payments set voided_at = now(), void_reason = 'engano'
 where id = '93270000-0000-0000-0000-000000000003';
update public.invoicing_settings set company_id = 12345;
insert into public.payment_invoices (id, payment_id, number, issued_on, source, provider_document_id) values
  ('83270000-0000-0000-0000-000000000001', '93270000-0000-0000-0000-000000000001', 'FR 2026/10', current_date, 'moloni', 777),
  ('83270000-0000-0000-0000-000000000002', '93270000-0000-0000-0000-000000000002', 'FR 2026/11', current_date, 'manual', null),
  ('83270000-0000-0000-0000-000000000004', '93270000-0000-0000-0000-000000000004', 'FR 2026/12', current_date, 'moloni', 888);

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

select pg_temp.act_as('a3270000-0000-0000-0000-000000000001');
set local role authenticated;
create temp table h on commit drop as select * from public.portal_payment_history();
select is((select count(*)::int from h), 2, 'só os pagamentos da Ana, sem o anulado');
select is((select payment_id from h limit 1), '93270000-0000-0000-0000-000000000002'::uuid, 'mais recente primeiro');
select is((select label from h where amount_cents = 3500), 'Outro pagamento', 'sem a nota interna');
select is((select invoice_number || '/' || invoice_pdf from h where amount_cents = 3500), 'FR 2026/10/true',
  'fatura do Moloni: com PDF');
select is((select invoice_number || '/' || invoice_pdf from h where amount_cents = 1500), 'FR 2026/11/false',
  'fatura registada à mão: sem PDF');
select is((select company_id || '/' || document_id from public.portal_invoice_pdf('83270000-0000-0000-0000-000000000001')),
  '12345/777', 'PDF da própria fatura');
select is_empty($$ select * from public.portal_invoice_pdf('83270000-0000-0000-0000-000000000004') $$,
  'fatura de outra cliente: nada');
select is_empty($$ select * from public.portal_invoice_pdf('83270000-0000-0000-0000-000000000002') $$,
  'fatura à mão: nada para descarregar');
reset role;

-- Equipa sem ficha de cliente e anónimos.
select pg_temp.act_as('a3270000-0000-0000-0000-0000000000ff');
set local role authenticated;
select is_empty($$ select * from public.portal_payment_history() $$, 'quem não é cliente não vê nada');
reset role;
set local role anon;
select throws_ok($$ select * from public.portal_payment_history() $$, '42501', null, 'anónimos não chamam');
reset role;

select * from finish();
rollback;

-- Área de cliente: pagamentos feitos e faturas-recibo para descarregar.
--   * public.portal_payment_history(limite): os pagamentos do próprio cliente (não anulados), o que se pagou
--     (nome do serviço/pack/mensalidade/produto; «Outro pagamento» quando é outra coisa, para nunca mostrar
--     notas internas) e a fatura-recibo (número e se há PDF no Moloni).
--   * public.portal_invoice_pdf(fatura): empresa e documento do Moloni, só se a fatura for de um pagamento do
--     próprio cliente; o servidor pede o link (temporário) ao Moloni na hora.
-- Só o próprio cliente (private.current_client_id()); nada para anónimos.

create function public.portal_payment_history(p_limit int default 50)
returns table (
  payment_id     uuid,
  paid_on        date,
  amount_cents   int,
  method         public.payment_method,
  kind           public.payment_kind,
  label          text,
  period_month   date,
  invoice_id     uuid,
  invoice_number text,
  invoice_pdf    boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.paid_on, p.amount_cents, p.method, p.kind,
         case p.kind
           when 'appointment' then coalesce(
             s.name || ' · ' || to_char(a.starts_at at time zone 'Europe/Lisbon', 'DD/MM/YYYY'), 'Consulta')
           when 'pack' then coalesce(cp.name, 'Pack')
           when 'pilates_monthly' then coalesce(p.item_name, 'Mensalidade')
           when 'pilates_single' then coalesce(p.item_name, 'Aula')
           when 'pilates_adjustment' then coalesce(p.item_name, 'Acerto anual')
           when 'product' then coalesce(pr.name, 'Produto')
               || case when coalesce(p.quantity, 1) > 1 then ' × ' || p.quantity else '' end
           else 'Outro pagamento'
         end,
         p.period_month,
         i.id, i.number,
         coalesce(i.source = 'moloni' and i.provider_document_id is not null, false)
    from public.manual_payments p
    left join public.appointments a on a.id = p.appointment_id
    left join public.services s on s.id = a.service_id
    left join public.client_packs cp on cp.id = p.client_pack_id
    left join public.products pr on pr.id = p.product_id
    left join public.payment_invoices i on i.payment_id = p.id and i.voided_at is null
   where p.client_id = private.current_client_id()
     and p.voided_at is null
   order by p.paid_on desc, p.created_at desc
   limit least(greatest(coalesce(p_limit, 50), 1), 200);
$$;

create function public.portal_invoice_pdf(p_invoice uuid)
returns table (company_id int, document_id bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select st.company_id, i.provider_document_id
    from public.payment_invoices i
    join public.manual_payments p on p.id = i.payment_id
    cross join public.invoicing_settings st
   where i.id = p_invoice
     and i.voided_at is null
     and i.source = 'moloni'
     and i.provider_document_id is not null
     and st.company_id is not null
     and p.voided_at is null
     and p.client_id = private.current_client_id();
$$;

comment on function public.portal_payment_history(int) is
  'Área de cliente: pagamentos do próprio cliente e a fatura-recibo de cada um (sem notas internas).';
comment on function public.portal_invoice_pdf(uuid) is
  'Área de cliente: documento do Moloni de uma fatura do próprio cliente (para pedir o PDF).';

revoke all on function public.portal_payment_history(int) from public, anon;
revoke all on function public.portal_invoice_pdf(uuid) from public, anon;
grant execute on function public.portal_payment_history(int) to authenticated;
grant execute on function public.portal_invoice_pdf(uuid) to authenticated;

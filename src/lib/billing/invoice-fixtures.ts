/** Dados de exemplo para os testes da faturação. */
import type { InvoiceJob, InvoicingSettings } from "./invoice-build";

export const settings: InvoicingSettings = {
  moloni_enabled: true,
  auto_issue: true,
  company_id: 5,
  document_set_id: 7,
  maturity_date_id: 3,
  exemption_reason: "M07",
  payment_method_ids: { cash: 1, mbway: 2, card: 3 },
  product_refs: {
    appointment: "CONSULTA",
    pack: "PACK",
    pilates: "PILATES",
    product: "PRODUTO",
    other: "OUTRO",
  },
  send_email: true,
  final_consumer_max_cents: 100000,
};

export const job: InvoiceJob = {
  id: "0b6c2a4e-1111-4222-8333-444455556666",
  attempts: 1,
  nif: "123456789",
  total_cents: 10000,
  client: {
    name: "Ana F. Lda",
    address: "Rua A",
    postal_code: "3840-000",
    city: "Vagos",
    email: "ana@example.pt",
  },
  lines: [
    {
      payment_id: "p1",
      kind: "appointment",
      amount_cents: 4000,
      method: "cash",
      paid_on: "2026-12-03",
      period_month: null,
      description: "Fisioterapia",
    },
    {
      payment_id: "p2",
      kind: "pilates_monthly",
      amount_cents: 4000,
      method: "mbway",
      paid_on: "2026-12-04",
      period_month: "2026-12-01",
      description: "Mensalidade 1×/semana",
    },
    {
      payment_id: "p3",
      kind: "other",
      amount_cents: 2000,
      method: "cash",
      paid_on: "2026-12-04",
      period_month: null,
      description: null,
    },
  ],
};

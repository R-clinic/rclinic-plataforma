import { describe, expect, it } from "vitest";
import { type InvoicingForm, parseInvoicingForm } from "./invoicing-settings";

const base: InvoicingForm = {
  enabled: true,
  autoIssue: false,
  sendEmail: true,
  companyId: "5",
  documentSetId: "",
  maturityDateId: "",
  exemptionReason: " m07 ",
  methods: { cash: "1", mbway: "", card: "3" },
  products: {
    appointment: "CONSULTA",
    pack: "PACK",
    pilates: "PILATES",
    product: "PRODUTO",
    other: "OUTRO",
  },
  finalConsumerMax: "1000,00",
};

describe("definições da faturação", () => {
  it("aceita e limpa os valores", () => {
    const r = parseInvoicingForm(base);
    expect(r).toEqual({
      ok: true,
      row: {
        moloni_enabled: true,
        auto_issue: false,
        send_email: true,
        company_id: 5,
        document_set_id: null,
        maturity_date_id: null,
        exemption_reason: "M07",
        payment_method_ids: { cash: 1, card: 3 },
        product_refs: {
          appointment: "CONSULTA",
          pack: "PACK",
          pilates: "PILATES",
          product: "PRODUTO",
          other: "OUTRO",
        },
        final_consumer_max_cents: 100000,
      },
    });
  });

  it("recusa valores inválidos", () => {
    expect(parseInvoicingForm({ ...base, exemptionReason: "9" }).ok).toBe(
      false,
    );
    expect(parseInvoicingForm({ ...base, companyId: "abc" }).ok).toBe(false);
    expect(parseInvoicingForm({ ...base, methods: { cash: "-1" } }).ok).toBe(
      false,
    );
    expect(
      parseInvoicingForm({ ...base, products: { ...base.products, pack: "" } })
        .ok,
    ).toBe(false);
    expect(parseInvoicingForm({ ...base, finalConsumerMax: "0" }).ok).toBe(
      false,
    );
  });
});

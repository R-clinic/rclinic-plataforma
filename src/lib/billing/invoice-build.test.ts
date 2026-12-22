import { describe, expect, it } from "vitest";
import {
  buildInvoiceReceipt,
  documentNumber,
  InvoiceConfigError,
  sendByEmail,
  lineName,
  ourReference,
  productGroup,
  validPostalCode,
} from "./invoice-build";
import { job, settings } from "./invoice-fixtures";

const ids = { appointment: 11, pilates: 12, other: 13 };

describe("fatura-recibo do Moloni", () => {
  it("uma linha por pagamento, isenta pelo motivo das definições", () => {
    const b = buildInvoiceReceipt({
      job,
      settings,
      customerId: 99,
      productIds: ids,
      today: "2026-12-04",
    });
    expect(b).toMatchObject({
      company_id: 5,
      document_set_id: 7,
      customer_id: 99,
      date: "2026-12-04",
      expiration_date: "2026-12-04",
      status: 1,
    });
    expect(b.products.map((p) => [p.product_id, p.name, p.price])).toEqual([
      [11, "Fisioterapia", 40],
      [12, "Mensalidade 1×/semana · dezembro de 2026", 40],
      [13, "Serviço", 20],
    ]);
    expect(b.products.every((p) => p.exemption_reason === "M07")).toBe(true);
    expect(b.products.every((p) => p.taxes.length === 0)).toBe(true);
  });

  it("pagamentos agrupados por forma de pagamento", () => {
    const b = buildInvoiceReceipt({
      job,
      settings,
      customerId: 99,
      productIds: ids,
      today: "2026-12-04",
    });
    expect(b.payments).toEqual([
      { payment_method_id: 1, date: "2026-12-04 12:00:00", value: 60 },
      { payment_method_id: 2, date: "2026-12-04 12:00:00", value: 40 },
    ]);
  });

  it("fatura para o seguro: uma linha por código, quantidade = sessões", () => {
    const b = buildInvoiceReceipt({
      job: {
        ...job,
        code_lines: [
          { code: "2273", label: "Ultra-sons", qty: 2, unit_cents: 2000 },
          {
            code: "2345",
            label: "Mobilização Articular Passiva",
            qty: 2,
            unit_cents: 3000,
          },
        ],
      },
      settings,
      customerId: 99,
      productIds: ids,
      today: "2026-12-04",
    });
    expect(
      b.products.map((p) => [p.product_id, p.name, p.qty, p.price]),
    ).toEqual([
      [11, "2273 - Ultra-sons", 2, 20],
      [11, "2345 - Mobilização Articular Passiva", 2, 30],
    ]);
    // Os recebimentos continuam iguais (o total não muda).
    expect(b.payments.reduce((t, p) => t + p.value, 0)).toBe(100);
    expect(() =>
      buildInvoiceReceipt({
        job: {
          ...job,
          code_lines: [
            { code: "2273", label: "Ultra-sons", qty: 1, unit_cents: 1 },
          ],
        },
        settings,
        customerId: 99,
        productIds: ids,
        today: "2026-12-04",
      }),
    ).toThrow(InvoiceConfigError);
  });

  it("falta de configuração não se repete sozinha", () => {
    expect(() =>
      buildInvoiceReceipt({
        job,
        settings: { ...settings, payment_method_ids: { cash: 1 } },
        customerId: 1,
        productIds: ids,
        today: "2026-12-04",
      }),
    ).toThrow(InvoiceConfigError);
    expect(() =>
      buildInvoiceReceipt({
        job,
        settings,
        customerId: 1,
        productIds: { appointment: 1 },
        today: "2026-12-04",
      }),
    ).toThrow(/Pilates/);
    expect(() =>
      buildInvoiceReceipt({
        job,
        settings: { ...settings, document_set_id: null },
        customerId: 1,
        productIds: ids,
        today: "2026-12-04",
      }),
    ).toThrow(/série/);
  });

  it("nomes, grupos, referência e número", () => {
    expect(productGroup("pilates_single")).toBe("pilates");
    expect(productGroup("pack")).toBe("pack");
    expect(lineName({ ...job.lines[0], description: "  " })).toBe("Consulta");
    expect(ourReference(job.id)).toBe("RC-0b6c2a4e1111");
    expect(
      documentNumber({
        number: 15,
        document_set: { name: "2026" },
        document_type: { saft_code: "FR" },
      }),
    ).toBe("FR 2026/15");
    expect(documentNumber({ number: null })).toBeNull();
    expect(validPostalCode("3840-385")).toBe("3840-385");
    expect(validPostalCode("3840")).toBeNull();
  });
});

describe("entrega da fatura", () => {
  it("a escolha da venda manda; sem escolha, segue a definição", () => {
    expect(sendByEmail({ delivery: "print" }, true)).toBe(false);
    expect(sendByEmail({ delivery: "email" }, false)).toBe(true);
    expect(sendByEmail({ delivery: null }, true)).toBe(true);
    expect(sendByEmail({}, false)).toBe(false);
  });
});

describe("produtos na fatura", () => {
  const line = (extra: object) => ({
    payment_id: "p9",
    kind: "product",
    amount_cents: 2500,
    method: "cash",
    paid_on: "2026-12-04",
    period_month: null,
    description: "Creme × 2",
    ...extra,
  });
  it("produto isento leva o seu código de isenção", () => {
    const b = buildInvoiceReceipt({
      job: {
        ...job,
        lines: [line({ exemption_code: "M07", vat_percent: null })],
      },
      settings,
      customerId: 99,
      productIds: { ...ids, product: 14 },
      today: "2026-12-04",
    });
    expect(b.products[0]).toMatchObject({
      product_id: 14,
      name: "Creme × 2",
      exemption_reason: "M07",
    });
  });
  it("produto com IVA não sai pela plataforma (falta o contabilista)", () => {
    expect(() =>
      buildInvoiceReceipt({
        job: {
          ...job,
          lines: [line({ vat_percent: 23, exemption_code: null })],
        },
        settings,
        customerId: 99,
        productIds: { ...ids, product: 14 },
        today: "2026-12-04",
      }),
    ).toThrow(InvoiceConfigError);
  });
});

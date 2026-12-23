import { describe, expect, it } from "vitest";
import {
  historyItem,
  historyWhat,
  invoiceText,
  type HistoryRow,
} from "./history";

const row = (over: Partial<HistoryRow> = {}): HistoryRow => ({
  payment_id: "p1",
  paid_on: "2026-12-20",
  amount_cents: 3500,
  method: "cash",
  kind: "appointment",
  label: "Fisioterapia · 20/12/2026",
  period_month: null,
  invoice_id: null,
  invoice_number: null,
  invoice_pdf: false,
  ...over,
});

describe("historyWhat", () => {
  it("junta o mês às mensalidades", () => {
    expect(
      historyWhat(row({ label: "Pilates 1×", period_month: "2027-01-01" })),
    ).toMatch(/^Pilates 1× · jan/);
    expect(historyWhat(row())).toBe("Fisioterapia · 20/12/2026");
  });
});

describe("historyItem", () => {
  it("fatura do Moloni: link para o PDF", () => {
    const i = historyItem(
      row({ invoice_id: "f1", invoice_number: "FR 1", invoice_pdf: true }),
    );
    expect(i.invoice).toEqual({
      state: "pdf",
      number: "FR 1",
      href: "/cliente/pagamentos/fatura/f1",
    });
    expect(i.method).toBe("Dinheiro");
    expect(invoiceText(i.invoice)).toBe("Fatura-recibo FR 1");
  });
  it("fatura registada à mão: só o número", () => {
    const i = historyItem(row({ invoice_id: "f1", invoice_number: "FR 2" }));
    expect(i.invoice).toEqual({ state: "number", number: "FR 2" });
    expect(invoiceText(i.invoice)).toContain("peça uma cópia na receção");
  });
  it("ainda por faturar", () => {
    const i = historyItem(row({ method: "mb_reference" }));
    expect(i.invoice).toEqual({ state: "pending" });
    expect(i.method).toBe("Referência Multibanco");
    expect(invoiceText(i.invoice)).toBe("Fatura-recibo ainda por emitir");
  });
});

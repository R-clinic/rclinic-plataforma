import { describe, expect, it } from "vitest";
import { groupMonths, monthList, monthsTotals, payableMonths } from "./months";

const row = (
  client: string,
  month: string,
  status: string,
  extra: Partial<{ price_cents: number; paid_cents: number | null }> = {},
) => ({
  client_id: client,
  client_name: client.toUpperCase(),
  month,
  plan_id: `p-${client}`,
  price_cents: 4000,
  product_name: "Mensalidade 1×/semana",
  paid_cents: status === "paid" ? 4000 : null,
  due_on: month.replace(/-01$/, "-08"),
  status,
  ...extra,
});

describe("mensalidades por vários meses", () => {
  it("lista de meses atravessa o ano", () => {
    expect(monthList("2026-11", 4)).toEqual([
      "2026-11-01",
      "2026-12-01",
      "2027-01-01",
      "2027-02-01",
    ]);
  });

  it("agrupa por cliente, pela ordem da BD", () => {
    const g = groupMonths([
      row("b", "2026-11-01", "paid"),
      row("b", "2026-12-01", "due"),
      row("a", "2026-12-01", "upcoming"),
    ]);
    expect(g.map((r) => r.clientId)).toEqual(["b", "a"]);
    expect(Object.keys(g[0].cells)).toEqual(["2026-11-01", "2026-12-01"]);
    expect(g[0].cells["2026-12-01"].status).toBe("due");
  });

  it("a pagar: escolhe os em dívida; sem dívida, o 1.º por pagar", () => {
    const [b] = groupMonths([
      row("b", "2027-01-01", "upcoming"),
      row("b", "2026-11-01", "due"),
      row("b", "2026-10-01", "paid"),
      row("b", "2026-12-01", "due"),
    ]);
    const p = payableMonths(b);
    expect(p.options.map((o) => o.month)).toEqual([
      "2026-11-01",
      "2026-12-01",
      "2027-01-01",
    ]);
    expect(p.preselected).toEqual(["2026-11-01", "2026-12-01"]);
    const [a] = groupMonths([
      row("a", "2027-02-01", "upcoming"),
      row("a", "2027-01-01", "upcoming"),
    ]);
    expect(payableMonths(a).preselected).toEqual(["2027-01-01"]);
  });

  it("mensalidade a 0 € não se paga", () => {
    const [a] = groupMonths([
      row("a", "2026-12-01", "due", { price_cents: 0 }),
    ]);
    expect(payableMonths(a).options).toEqual([]);
  });

  it("totais", () => {
    const g = groupMonths([
      row("a", "2026-11-01", "due"),
      row("a", "2026-12-01", "due"),
      row("b", "2026-12-01", "paid", { paid_cents: 3000 }),
      row("c", "2026-12-01", "upcoming"),
    ]);
    expect(monthsTotals(g)).toEqual({
      dueCents: 8000,
      paidCents: 3000,
      debtors: 1,
    });
  });
});

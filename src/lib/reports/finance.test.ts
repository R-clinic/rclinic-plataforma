import { describe, expect, it } from "vitest";
import {
  accountsFor,
  averageMargin,
  change,
  fetchSpan,
  financeCsv,
  financeRange,
  indicators,
  type FinanceData,
} from "./finance";
import {
  buildExpenseImport,
  guessCategory,
  guessExpenseColumns,
  parseAmount,
} from "./expense-import";

const data: FinanceData = {
  revenue: [
    { month: "2026-10-01", amount_cents: 2_000_000 },
    { month: "2026-11-01", amount_cents: 2_486_000 },
  ],
  expenses: [
    { month: "2026-11-01", category: "staff", amount_cents: 1_190_000 },
    { month: "2026-11-01", category: "contractors", amount_cents: 315_000 },
    { month: "2026-11-01", category: "rent", amount_cents: 180_000 },
    { month: "2026-11-01", category: "supplies", amount_cents: 54_000 },
    { month: "2026-11-01", category: "other", amount_cents: 211_000 },
    { month: "2026-11-01", category: "depreciation", amount_cents: 45_000 },
    { month: "2026-11-01", category: "interest", amount_cents: 12_000 },
    { month: "2026-10-01", category: "rent", amount_cents: 180_000 },
  ],
  activity: [
    { month: "2026-11-01", n: 612, minutes: 28_200, value_cents: 1_868_000 },
  ],
  packs_unused_cents: 238_000,
};

describe("período do financeiro", () => {
  it("mês por omissão, com o anterior e 12 meses no gráfico", () => {
    const r = financeRange({}, "2026-11-21");
    expect(r).toMatchObject({
      period: "mes",
      from: "2026-11-01",
      to: "2026-11-30",
      months: ["2026-11-01"],
      prevMonths: ["2026-10-01"],
      prev: "2026-10-01",
      next: "2026-12-01",
      label: "Novembro de 2026",
    });
    expect(r.chartMonths[0]).toBe("2025-12-01");
    expect(r.chartMonths).toHaveLength(12);
  });
  it("trimestre e ano", () => {
    const q = financeRange(
      { periodo: "trimestre", data: "2026-11-05" },
      "2026-12-21",
    );
    expect(q.months).toEqual(["2026-10-01", "2026-11-01", "2026-12-01"]);
    expect(q.label).toBe("4.º trimestre de 2026");
    expect(q.prev).toBe("2026-07-01");
    const y = financeRange(
      { periodo: "ano", data: "2026-03-10" },
      "2026-12-21",
    );
    expect(y.to).toBe("2026-12-31");
    expect(y.prevMonths[0]).toBe("2025-01-01");
  });
  it("12 meses anda de mês em mês e pede 24 meses à BD", () => {
    const r = financeRange(
      { periodo: "12meses", data: "2026-11-01" },
      "2026-12-21",
    );
    expect(r.months[0]).toBe("2025-12-01");
    expect(r.next).toBe("2026-12-01");
    expect(fetchSpan(r)).toEqual({ from: "2024-12-01", to: "2026-11-30" });
  });
});

describe("contas", () => {
  const a = accountsFor(data, ["2026-11-01"]);
  it("EBITDA = receita − despesas do dia a dia; amortizações e juros abaixo", () => {
    expect(a.revenue).toBe(2_486_000);
    expect(a.operatingTotal).toBe(1_950_000);
    expect(a.ebitda).toBe(536_000);
    expect(a.margin).toBeCloseTo(0.2156, 3);
    expect(a.preTax).toBe(479_000);
    expect(a.net).toBeNull();
    expect(a.operating.map((o) => o.id)).toEqual([
      "staff",
      "contractors",
      "rent",
      "supplies",
      "other",
    ]);
  });
  it("indicadores", () => {
    const i = indicators(a, 1);
    expect(i.avgPerAppointment).toBe(3052);
    expect(i.perHour).toBe(3974);
    // fixos 15 810 € ÷ (1 − 3 690/24 860)
    expect(i.breakEvenMonthly).toBe(1_856_573);
    expect(i.aboveBreakEven).toBe(2_486_000 - 1_856_573);
    expect(i.staffShare).toBeCloseTo(0.6054, 3);
  });
  it("sem despesas não há ponto de equilíbrio nem peso do pessoal", () => {
    const i = indicators(
      accountsFor({ ...data, expenses: [] }, ["2026-11-01"]),
      1,
    );
    expect(i.breakEvenMonthly).toBeNull();
    expect(i.staffShare).toBeNull();
  });
  it("margem média só dos meses com despesas", () => {
    expect(
      averageMargin(data, ["2026-09-01", "2026-10-01", "2026-11-01"]),
    ).toBeCloseTo((1_820_000 + 536_000) / 4_486_000, 4);
    expect(change(110, 100)).toBeCloseTo(0.1);
    expect(change(5, 0)).toBeNull();
  });
  it("Excel com um mês por coluna e total", () => {
    const csv = financeCsv(
      data,
      financeRange({ periodo: "trimestre", data: "2026-10-01" }, "2026-12-21"),
    );
    expect(csv).toContain("Receita (recebida);20000,00;24860,00;0,00;44860,00");
    expect(csv).toContain("EBITDA;18200,00;5360,00;0,00;23560,00");
  });
});

describe("importar do contabilista", () => {
  it("valores à portuguesa e do Excel", () => {
    expect(parseAmount("1.234,56 €")).toBe(123456);
    expect(parseAmount("1234,5")).toBe(123450);
    expect(parseAmount("1234.56")).toBe(123456);
    expect(parseAmount("1,234.56")).toBe(123456);
    expect(parseAmount("(12,00)")).toBe(-1200);
    expect(parseAmount("abc")).toBeNull();
  });
  it("categoria pela conta SNC ou pelas palavras", () => {
    expect(guessCategory("6261", "Rendas e alugueres")).toBe("rent");
    expect(guessCategory("6242", "Água")).toBe("utilities");
    expect(guessCategory("", "63 Gastos com o pessoal")).toBe("staff");
    expect(guessCategory("12", "Depósitos à ordem")).toBe("skip");
    expect(guessCategory("72", "Prestações de serviços")).toBe("skip");
    expect(guessCategory("", "Avença contabilidade")).toBe("accounting");
    expect(guessCategory("", "Coisa estranha")).toBeNull();
  });
  it("pré-visualização", () => {
    const table = [
      ["Conta", "Descrição", "Débito"],
      ["6261", "Rendas", "1.800,00"],
      ["63", "Gastos com o pessoal", "11900"],
      ["12", "Banco", "500"],
      ["", "Coisa estranha", "10"],
      ["", "Total", "14210"],
    ];
    const cols = guessExpenseColumns(table[0]);
    expect(cols).toEqual({ date: -1, account: 0, description: 1, amount: 2 });
    const rows = buildExpenseImport(table, cols, "2026-11-01", "2026-12-21");
    expect(
      rows.map((r) => [r.category, r.amountCents, r.include, r.date]),
    ).toEqual([
      ["rent", 180000, true, "2026-11-30"],
      ["staff", 1190000, true, "2026-11-30"],
      [null, 50000, false, "2026-11-30"],
      [null, 1000, false, "2026-11-30"],
    ]);
    expect(rows[0].description).toBe("6261 Rendas");
  });
});

describe("cabeçalho do ficheiro", () => {
  it("salta as linhas de título", async () => {
    const { fromHeaderRow } = await import("./expense-import");
    const t = [
      ["Balancete"],
      ["Novembro 2026"],
      ["Conta", "Designação", "Débito"],
      ["63", "Pessoal", "10"],
    ];
    expect(fromHeaderRow(t)[0]).toEqual(["Conta", "Designação", "Débito"]);
    expect(
      fromHeaderRow([
        ["a", "b"],
        ["1", "2"],
      ])[0],
    ).toEqual(["a", "b"]);
  });
});

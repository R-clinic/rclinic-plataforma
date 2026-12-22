import { describe, expect, it } from "vitest";
import { changeText, previousRange, reportRange } from "./range";
import {
  noShowRate,
  reportCsv,
  summarize,
  timeline,
  type ReportData,
} from "./summary";

const TODAY = "2026-11-28";

describe("reportRange", () => {
  it("mês por omissão", () => {
    const r = reportRange({}, TODAY);
    expect(r).toMatchObject({
      period: "mes",
      from: "2026-11-01",
      to: "2026-11-30",
      prev: "2026-10-01",
      next: "2026-12-01",
    });
    expect(r.label).toBe("Novembro de 2026");
  });
  it("semana de segunda a domingo", () => {
    const r = reportRange({ periodo: "semana", data: "2026-11-28" }, TODAY);
    expect([r.from, r.to]).toEqual(["2026-11-23", "2026-11-29"]);
  });
  it("ano e dia", () => {
    expect(
      reportRange({ periodo: "ano", data: "2025-06-01" }, TODAY),
    ).toMatchObject({
      from: "2025-01-01",
      to: "2025-12-31",
    });
    expect(reportRange({ periodo: "dia", data: "x" }, TODAY)).toMatchObject({
      from: TODAY,
      to: TODAY,
    });
  });
  it("intervalo: troca as datas e limita a 2 anos", () => {
    expect(
      reportRange(
        { periodo: "intervalo", de: "2026-11-10", ate: "2026-11-01" },
        TODAY,
      ),
    ).toMatchObject({ from: "2026-11-01", to: "2026-11-10", prev: null });
    expect(
      reportRange(
        { periodo: "intervalo", de: "2020-01-01", ate: "2026-11-01" },
        TODAY,
      ).from,
    ).toBe("2024-10-31");
  });
});

const data: ReportData = {
  appointments: [
    {
      staff_id: "a",
      staff_name: "Ana",
      discipline: "Fisioterapia",
      status: "completed",
      source: "staff",
      n: 3,
      minutes: 180,
      value_cents: 12000,
    },
    {
      staff_id: "a",
      staff_name: "Ana",
      discipline: "Fisioterapia",
      status: "no_show",
      source: "portal",
      n: 1,
      minutes: 60,
      value_cents: 4000,
    },
    {
      staff_id: "b",
      staff_name: "Bruno",
      discipline: "Osteopatia",
      status: "confirmed",
      source: "portal",
      n: 2,
      minutes: 120,
      value_cents: 9000,
    },
    {
      staff_id: "b",
      staff_name: "Bruno",
      discipline: "Osteopatia",
      status: "cancelled_late",
      source: "staff",
      n: 1,
      minutes: 60,
      value_cents: 4500,
    },
  ],
  pilates: [
    {
      staff_id: "c",
      staff_name: "Carla",
      sessions: 8,
      cancelled: 1,
      attended: 40,
      no_show: 2,
      booked: 42,
    },
  ],
  payments: [
    { kind: "pilates_monthly", method: "mbway", n: 5, amount_cents: 22500 },
  ],
  new_clients: 4,
  days: [],
};

describe("summarize", () => {
  const s = summarize(data);
  it("totais: só as realizadas contam para horas e valor", () => {
    expect(s.total).toMatchObject({
      done: 3,
      open: 2,
      noShow: 1,
      cancelledLate: 1,
      online: 3,
      minutes: 180,
      valueCents: 12000,
    });
    expect(noShowRate(s.total)).toBeCloseTo(0.25);
  });
  it("por profissional, incluindo quem só dá Pilates", () => {
    expect(s.staff.map((x) => x.name)).toEqual(["Ana", "Bruno", "Carla"]);
    expect(s.staff[2].pilates?.attended).toBe(40);
  });
  it("por área e pagamentos", () => {
    expect(s.disciplines[0]).toMatchObject({ name: "Fisioterapia" });
    expect(s.paymentsCents).toBe(22500);
  });
  it("CSV com ponto e vírgula e vírgula decimal", () => {
    const csv = reportCsv("Novembro de 2026", s);
    expect(csv).toContain("Ana;3;3,0;1;0;0;0;1;120,00;0;0");
    expect(csv).toContain("Mensalidades de Pilates;MB WAY;5;225,00");
    expect(csv).toContain("Clientes novos;4");
  });
});

describe("timeline", () => {
  const days = [
    { day: "2026-01-05", n: 3, value_cents: 100 },
    { day: "2026-01-20", n: 2, value_cents: 50 },
    { day: "2026-03-02", n: 1, value_cents: 10 },
  ];
  it("por dia num mês, por mês num ano, nada num só dia", () => {
    expect(timeline(days, "2026-01-01", "2026-03-02")).toHaveLength(3);
    expect(timeline(days, "2026-01-01", "2026-12-31")).toEqual([
      { key: "2026-01", n: 5, valueCents: 150 },
      { key: "2026-03", n: 1, valueCents: 10 },
    ]);
    expect(timeline(days, "2026-01-05", "2026-01-05")).toEqual([]);
  });
});

describe("comparar com o período anterior", () => {
  it("mês a decorrer compara até ao mesmo dia do mês anterior", () => {
    const r = reportRange({ periodo: "mes", data: "2026-12-22" }, "2026-12-22");
    expect(previousRange(r, "2026-12-22")).toMatchObject({
      from: "2026-11-01",
      to: "2026-11-22",
      partial: true,
    });
  });
  it("mês acabado compara com o mês anterior inteiro (março → fevereiro)", () => {
    const r = reportRange({ periodo: "mes", data: "2026-03-10" }, "2026-12-22");
    expect(previousRange(r, "2026-12-22")).toMatchObject({
      from: "2026-02-01",
      to: "2026-02-28",
      partial: false,
    });
  });
  it("31 de março a decorrer não passa do fim de fevereiro", () => {
    const r = reportRange({ periodo: "mes", data: "2026-03-31" }, "2026-03-30");
    expect(previousRange(r, "2026-03-30").to).toBe("2026-02-28");
  });
  it("intervalo compara com os mesmos dias logo antes", () => {
    const r = reportRange(
      { periodo: "intervalo", de: "2026-12-11", ate: "2026-12-20" },
      "2026-12-22",
    );
    expect(previousRange(r, "2026-12-22")).toMatchObject({
      from: "2026-12-01",
      to: "2026-12-10",
    });
  });
  it("texto da diferença", () => {
    expect(changeText(112, 100)).toBe("+12 %");
    expect(changeText(95, 100)).toBe("−5 %");
    expect(changeText(100, 100)).toBe("igual");
    expect(changeText(0, 0)).toBe("igual");
    expect(changeText(5, 0)).toBeNull();
  });
});

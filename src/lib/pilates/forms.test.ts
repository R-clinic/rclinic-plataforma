import { describe, expect, it } from "vitest";
import { parsePayment, parsePlan, parseTemplate } from "./forms";
import { pilatesError } from "./labels";

const id = "00000000-0000-4000-a000-000000000001";
const tpl = {
  name: "Pilates segunda 18h",
  serviceId: id,
  staffId: id,
  resourceId: id,
  weekday: "1",
  startTime: "18:00",
  durationMin: "50",
  capacity: "5",
  opensDaysBefore: "",
  startsOn: "2026-12-01",
  endsOn: "",
  isActive: true,
};

describe("parseTemplate", () => {
  it("válida", () => {
    const r = parseTemplate(tpl);
    expect(r.ok && r.row).toMatchObject({
      weekday: 1,
      capacity: 5,
      opens_days_before: null,
      ends_on: null,
    });
  });
  it("recusa hora, lotação e datas erradas", () => {
    expect(parseTemplate({ ...tpl, startTime: "25:00" }).ok).toBe(false);
    expect(parseTemplate({ ...tpl, capacity: "0" }).ok).toBe(false);
    expect(parseTemplate({ ...tpl, endsOn: "2026-11-01" }).ok).toBe(false);
    expect(parseTemplate({ ...tpl, weekday: "8" }).ok).toBe(false);
  });
});

describe("parsePlan", () => {
  it("preço em cêntimos", () => {
    const r = parsePlan({
      clientId: id,
      classesPerWeek: "2",
      price: "65,50",
      startsOn: "2026-12-01",
      note: "",
    });
    expect(r.ok && r.row.monthly_price_cents).toBe(6550);
  });
  it("vezes por semana entre 1 e 5", () => {
    expect(
      parsePlan({
        clientId: id,
        classesPerWeek: "6",
        price: "10",
        startsOn: "2026-12-01",
        note: "",
      }).ok,
    ).toBe(false);
  });
});

describe("parsePayment", () => {
  const base = {
    clientId: id,
    kind: "pilates_monthly" as const,
    planId: id,
    periodMonth: "2026-12-01",
    amount: "45",
    method: "mbway" as const,
    paidOn: "2026-12-02",
    note: "",
  };
  it("mensalidade precisa do mês", () => {
    expect(parsePayment(base).ok).toBe(true);
    expect(parsePayment({ ...base, periodMonth: "2026-12-15" }).ok).toBe(false);
  });
  it("outros pagamentos não guardam mês", () => {
    const r = parsePayment({ ...base, kind: "pilates_single" });
    expect(r.ok && [r.row.plan_id, r.row.period_month]).toEqual([null, null]);
  });
  it("valor zero recusado", () => {
    expect(parsePayment({ ...base, amount: "0" }).ok).toBe(false);
  });
});

describe("pilatesError", () => {
  it("usa a mensagem das regras do Pilates", () => {
    expect(
      pilatesError({
        code: "23514",
        hint: "class_full",
        message: "Aula cheia (01/12 18:00).",
      }),
    ).toBe("Aula cheia (01/12 18:00).");
  });
  it("traduz conflitos e permissões", () => {
    expect(pilatesError({ code: "42501" })).toMatch(/permissão/);
    expect(pilatesError({ code: "23P01", hint: "conflict_resource" })).toMatch(
      /ocupados/,
    );
  });
});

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
  const base = {
    clientId: id,
    productId: id,
    price: "65,50",
    reason: "",
    startsOn: "2026-12-01",
  };
  it("preço em cêntimos", () => {
    const r = parsePlan(base);
    expect(r.ok && r.value.priceCents).toBe(6550);
    expect(r.ok && r.value.reason).toBe(null);
  });
  it("tem de escolher a mensalidade do preçário", () => {
    expect(parsePlan({ ...base, productId: "" }).ok).toBe(false);
  });
  it("motivo guardado sem espaços", () => {
    const r = parsePlan({ ...base, reason: "  Família  " });
    expect(r.ok && r.value.reason).toBe("Família");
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
  it("artigo do preçário vai com o pagamento", () => {
    const r = parsePayment({ ...base, kind: "pilates_single", productId: id });
    expect(r.ok && r.row.pilates_product_id).toBe(id);
    expect(parsePayment({ ...base, productId: "x" }).ok).toBe(false);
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

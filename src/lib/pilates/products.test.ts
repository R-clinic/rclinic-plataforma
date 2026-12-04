import { describe, expect, it } from "vitest";
import {
  needsReason,
  parseProduct,
  paymentItemLabel,
  paymentKindFor,
  suggestionText,
  type PlanSuggestion,
} from "./products";

describe("parseProduct", () => {
  it("mensalidade: vezes por semana e nome por omissão", () => {
    const r = parseProduct({
      kind: "monthly",
      classesPerWeek: "2",
      name: "",
      price: "60,00",
      isActive: true,
    });
    expect(r).toEqual({
      ok: true,
      row: {
        kind: "monthly",
        classes_per_week: 2,
        name: "Mensalidade 2×/semana",
        price_cents: 6000,
        is_active: true,
      },
    });
  });
  it("mensalidade sem vezes por semana não passa", () => {
    expect(
      parseProduct({
        kind: "monthly",
        classesPerWeek: "",
        name: "X",
        price: "1",
        isActive: true,
      }).ok,
    ).toBe(false);
  });
  it("acerto anual pode não ter preço; os outros não", () => {
    const acerto = parseProduct({
      kind: "adjustment",
      classesPerWeek: "",
      name: "Acerto anual",
      price: "",
      isActive: true,
    });
    expect(acerto.ok && acerto.row.price_cents).toBe(null);
    expect(acerto.ok && acerto.row.classes_per_week).toBe(null);
    expect(
      parseProduct({
        kind: "single",
        classesPerWeek: "",
        name: "Aula avulsa",
        price: "",
        isActive: true,
      }).ok,
    ).toBe(false);
  });
});

describe("pagamentos", () => {
  it("tipo de pagamento por artigo", () => {
    expect(paymentKindFor("monthly")).toBe("pilates_monthly");
    expect(paymentKindFor("trial")).toBe("pilates_single");
    expect(paymentKindFor("single")).toBe("pilates_single");
    expect(paymentKindFor("adjustment")).toBe("pilates_adjustment");
  });
  it("nome na Caixa: artigo e mês", () => {
    expect(
      paymentItemLabel(
        { item_name: "Mensalidade 2×/semana", period_month: "2026-12-01" },
        "Mensalidade de Pilates",
      ),
    ).toBe("Mensalidade 2×/semana · dezembro de 2026");
    expect(
      paymentItemLabel({ item_name: "Aula avulsa" }, "Aula de Pilates"),
    ).toBe("Aula avulsa");
    expect(paymentItemLabel({}, "Marcação")).toBe("Marcação");
  });
  it("preço especial precisa de motivo", () => {
    expect(needsReason("55,00", 6000)).toBe(true);
    expect(needsReason("60", 6000)).toBe(false);
    expect(needsReason("", 6000)).toBe(false);
  });
});

describe("proposta de mensalidade", () => {
  const base: PlanSuggestion = {
    clientId: "c",
    clientName: "Ana",
    spots: 2,
    planId: "p",
    planClasses: 1,
    planPriceCents: 4000,
    planEndsOn: null,
    productId: "x",
    productName: "Mensalidade 2×/semana",
    productPriceCents: 6000,
    suggestFrom: "2027-01-01",
    action: "change",
  };
  it("mudança", () => {
    expect(suggestionText(base)).toBe(
      "Ana passa a ter 2 lugares fixos. Mudar a mensalidade de 1×/semana para Mensalidade 2×/semana?",
    );
  });
  it("sem artigo no preçário", () => {
    expect(
      suggestionText({ ...base, spots: 4, productId: null, productName: null }),
    ).toContain('não há "Mensalidade 4×/semana" no preçário');
  });
  it("saiu e nada a propor", () => {
    expect(suggestionText({ ...base, spots: 0, action: "end" })).toBe(
      "Ana já não tem lugares fixos. Terminar a mensalidade?",
    );
    expect(suggestionText({ ...base, action: "none" })).toBe(null);
  });
});

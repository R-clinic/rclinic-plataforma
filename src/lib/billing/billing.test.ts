import { describe, expect, it } from "vitest";
import { businessDaysSince, cashTotals } from "./cash";
import { billingError, packSummary } from "./labels";
import { parsePackType, validityLabel } from "./packs";

const S = "5e150000-0000-4000-8000-000000000001";

describe("tipo de pack", () => {
  const base = {
    name: " Pack  10 fisio ",
    sessions: "10",
    price: "350,00",
    validityDays: "180",
    serviceIds: [S, S],
  };
  it("aceita e limpa", () => {
    expect(parsePackType(base, [S])).toEqual({
      ok: true,
      row: {
        name: "Pack 10 fisio",
        sessions: 10,
        priceCents: 35000,
        validityDays: 180,
        serviceIds: [S],
      },
    });
  });
  it("sem prazo, e erros", () => {
    const r = parsePackType({ ...base, validityDays: "" }, [S]);
    expect(r.ok && r.row.validityDays).toBeNull();
    expect(parsePackType({ ...base, sessions: "0" }, [S]).ok).toBe(false);
    expect(parsePackType({ ...base, price: "abc" }, [S]).ok).toBe(false);
    expect(parsePackType({ ...base, serviceIds: [] }, [S]).ok).toBe(false);
    expect(parsePackType(base, []).ok).toBe(false);
  });
  it("prazo em palavras", () => {
    expect(validityLabel(null)).toBe("sem prazo");
    expect(validityLabel(180)).toBe("6 meses");
    expect(validityLabel(365)).toBe("1 ano");
    expect(validityLabel(45)).toBe("45 dias");
  });
  it("sessões por usar", () => {
    expect(packSummary({ sessions_total: 10, used: 3, expires_on: null })).toBe(
      "7 de 10 sessões por usar",
    );
  });
});

describe("caixa", () => {
  it("totais por forma e por estado", () => {
    const t = cashTotals([
      { method: "cash", state: "pending", count: 2, amount_cents: 8000 },
      { method: "cash", state: "final", count: 1, amount_cents: 4000 },
      { method: "mbway", state: "nif", count: 1, amount_cents: 3500 },
    ]);
    expect(t).toEqual({
      byMethod: { cash: 12000, mbway: 3500 },
      byState: { pending: 8000, nif: 3500, final: 4000 },
      total: 15500,
      count: 4,
    });
  });
  it("dias úteis sem fatura", () => {
    // sexta → segunda seguinte = 1 dia útil; sexta → sexta seguinte = 5.
    expect(businessDaysSince("2026-11-27", "2026-11-30")).toBe(1);
    expect(businessDaysSince("2026-11-27", "2026-12-04")).toBe(5);
    expect(businessDaysSince("2026-11-30", "2026-11-30")).toBe(0);
  });
  it("erros da base de dados em português", () => {
    expect(billingError({ hint: "pack_empty" })).toBe(
      "Este pack já não tem sessões.",
    );
    expect(billingError({ code: "42501" })).toBe(
      "Não tens permissão para isto.",
    );
  });
});

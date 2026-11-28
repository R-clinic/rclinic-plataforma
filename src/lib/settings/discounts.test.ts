import { describe, expect, it } from "vitest";
import {
  discountAmount,
  discountUsable,
  discountValueLabel,
  parseDiscount,
  type Discount,
} from "./discounts";

const base = {
  name: " Estudante ",
  kind: "percent" as const,
  value: "10",
  startsOn: "",
  endsOn: "",
  disciplineId: "",
};

describe("parseDiscount", () => {
  it("percentagem", () => {
    expect(parseDiscount(base, ["physio"])).toEqual({
      ok: true,
      row: {
        name: "Estudante",
        percent: 10,
        amount_cents: null,
        starts_on: null,
        ends_on: null,
        discipline_id: null,
      },
    });
  });
  it("valor fixo, com datas e especialidade", () => {
    const r = parseDiscount(
      {
        ...base,
        kind: "amount",
        value: "5,50",
        startsOn: "2026-12-01",
        endsOn: "2026-12-31",
        disciplineId: "physio",
      },
      ["physio"],
    );
    expect(r.ok && r.row.amount_cents).toBe(550);
  });
  it("erros explicados", () => {
    expect(parseDiscount({ ...base, value: "150" }, []).ok).toBe(false);
    expect(
      parseDiscount(
        { ...base, startsOn: "2026-12-31", endsOn: "2026-12-01" },
        [],
      ).ok,
    ).toBe(false);
    expect(parseDiscount({ ...base, disciplineId: "x" }, []).ok).toBe(false);
  });
});

describe("cálculo e validade", () => {
  const d: Discount = {
    id: "1",
    name: "Promo",
    percent: 15,
    amountCents: null,
    startsOn: "2026-12-01",
    endsOn: "2026-12-31",
    disciplineId: "physio",
    isActive: true,
  };
  it("só nas datas e na especialidade", () => {
    expect(discountUsable(d, "2026-12-10", "physio")).toBe(true);
    expect(discountUsable(d, "2027-01-01", "physio")).toBe(false);
    expect(discountUsable(d, "2026-12-10", "pilates")).toBe(false);
  });
  it("valores", () => {
    expect(discountAmount(d, 4000)).toBe(600);
    expect(discountAmount({ percent: null, amountCents: 5000 }, 4000)).toBe(
      4000,
    );
    expect(discountValueLabel(d)).toBe("15 %");
  });
});

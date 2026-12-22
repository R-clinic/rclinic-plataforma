import { describe, expect, it } from "vitest";
import {
  parseProduct,
  parseStockMove,
  productDraft,
  stockState,
  vatLabel,
} from "./products";

const base = {
  name: " Creme   de massagem ",
  reference: "CR01",
  price: "12,50",
  vat: "23",
  minStock: "2",
  isActive: true,
};

describe("parseProduct", () => {
  it("aceita taxa de IVA", () => {
    expect(parseProduct(base)).toEqual({
      ok: true,
      row: {
        name: "Creme de massagem",
        reference: "CR01",
        price_cents: 1250,
        vat_percent: 23,
        exemption_code: null,
        min_stock: 2,
        is_active: true,
      },
    });
  });
  it("aceita isenção com código", () => {
    const r = parseProduct({ ...base, vat: "m07", reference: "" });
    expect(r.ok && r.row).toMatchObject({
      vat_percent: null,
      exemption_code: "M07",
      reference: null,
    });
  });
  it("obriga a escolher o IVA (nada assumido)", () => {
    expect(parseProduct({ ...base, vat: "" }).ok).toBe(false);
    expect(parseProduct({ ...base, vat: "21" }).ok).toBe(false);
  });
  it("recusa preço e stock mínimo inválidos", () => {
    expect(parseProduct({ ...base, price: "0" }).ok).toBe(false);
    expect(parseProduct({ ...base, minStock: "-1" }).ok).toBe(false);
    expect(parseProduct({ ...base, minStock: "" }).ok).toBe(true);
  });
  it("o rascunho volta a dar o mesmo produto", () => {
    const d = productDraft({
      id: "x",
      name: "Ligadura",
      reference: null,
      price_cents: 500,
      vat_percent: null,
      exemption_code: "M07",
      min_stock: 0,
      is_active: true,
      stock: 3,
      last_move_at: null,
    });
    expect(d).toMatchObject({ price: "5,00", vat: "M07" });
    expect(parseProduct(d).ok).toBe(true);
  });
});

describe("parseStockMove", () => {
  it("entrada com e sem custo", () => {
    expect(
      parseStockMove({ kind: "in", qty: "10", cost: "6,00", reason: "" }),
    ).toEqual({
      ok: true,
      kind: "in",
      qty: 10,
      unitCostCents: 600,
      reason: null,
    });
    expect(
      parseStockMove({ kind: "in", qty: "3", cost: "", reason: "" }),
    ).toMatchObject({ ok: true, unitCostCents: null });
    expect(
      parseStockMove({ kind: "in", qty: "-3", cost: "", reason: "" }).ok,
    ).toBe(false);
  });
  it("acerto a mais ou a menos, sempre com motivo", () => {
    expect(
      parseStockMove({ kind: "adjust", qty: "-1", cost: "", reason: "Partiu" }),
    ).toMatchObject({ ok: true, qty: -1, reason: "Partiu" });
    expect(
      parseStockMove({
        kind: "adjust",
        qty: "+2",
        cost: "",
        reason: "Contagem",
      }),
    ).toMatchObject({ ok: true, qty: 2 });
    expect(
      parseStockMove({ kind: "adjust", qty: "-1", cost: "", reason: "" }).ok,
    ).toBe(false);
    expect(
      parseStockMove({ kind: "adjust", qty: "0", cost: "", reason: "xxx" }).ok,
    ).toBe(false);
  });
});

describe("stockState e IVA", () => {
  it("negativo pede conferir; no mínimo avisa", () => {
    expect(stockState(-1, 2)).toBe("negative");
    expect(stockState(2, 2)).toBe("low");
    expect(stockState(0, 0)).toBe("low");
    expect(stockState(3, 2)).toBe("ok");
  });
  it("nome do IVA", () => {
    expect(vatLabel({ vat_percent: 23, exemption_code: null })).toBe(
      "IVA 23 %",
    );
    expect(vatLabel({ vat_percent: null, exemption_code: "M07" })).toBe(
      "Isento (M07)",
    );
  });
});

import { describe, expect, it } from "vitest";
import { contrastRatio, isUsableStaffColor, STAFF_COLORS, tint } from "./color";

describe("tint", () => {
  it("clareia a cor na direção do branco", () => {
    expect(tint("#000000", 0.5)).toBe("#808080");
    expect(tint("#ffffff")).toBe("#ffffff");
    expect(tint("#1f5fa8")).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("cor inválida dá um cinzento claro", () => {
    expect(tint("azul")).toBe("#eef1f4");
  });
});

describe("cores dos profissionais", () => {
  it("contraste conhecido: preto/branco = 21", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
  });

  it("todas as cores sugeridas leem-se sobre o fundo do cartão", () => {
    for (const c of STAFF_COLORS) expect(isUsableStaffColor(c)).toBe(true);
  });

  it("recusa cores claras demais ou mal escritas", () => {
    expect(isUsableStaffColor("#ffee88")).toBe(false);
    expect(isUsableStaffColor("#c89d56")).toBe(false); // dourado da marca
    expect(isUsableStaffColor("#ABCDEF")).toBe(false); // só minúsculas
    expect(isUsableStaffColor("azul")).toBe(false);
  });
});

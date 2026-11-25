import { describe, expect, it } from "vitest";
import { tint } from "./color";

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

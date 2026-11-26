import { describe, expect, it } from "vitest";
import { formatPhonePt, promoUntil } from "./format";

describe("formatos do site", () => {
  it("telefone português em grupos de 3", () => {
    expect(formatPhonePt("+351234000000")).toBe("234 000 000");
    expect(formatPhonePt("+442079460958")).toBe("+442079460958");
    expect(formatPhonePt(null)).toBeNull();
  });
  it("data de fim de uma promoção", () => {
    expect(promoUntil("2026-12-31")).toBe("Até 31 de dezembro");
    expect(promoUntil(null)).toBeNull();
  });
});

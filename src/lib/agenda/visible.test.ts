import { describe, expect, it } from "vitest";
import { visibleHours } from "./visible";

describe("visibleHours", () => {
  it("mantém 7:00–21:00 por omissão", () => {
    expect(visibleHours([])).toEqual({ startMin: 420, endMin: 1260 });
    expect(visibleHours([{ startMin: 540, endMin: 1140 }])).toEqual({
      startMin: 420,
      endMin: 1260,
    });
  });
  it("alarga até ao fim do horário mais tardio (22:00)", () => {
    expect(visibleHours([{ startMin: 540, endMin: 22 * 60 }])).toEqual({
      startMin: 420,
      endMin: 1320,
    });
  });
  it("arredonda à hora certa e começa mais cedo se preciso", () => {
    expect(
      visibleHours([
        { startMin: 6 * 60 + 30, endMin: 9 * 60 },
        { startMin: 20 * 60, endMin: 21 * 60 + 15 },
      ]),
    ).toEqual({ startMin: 360, endMin: 1320 });
  });
  it("não passa da meia-noite", () => {
    expect(visibleHours([{ startMin: 0, endMin: 24 * 60 }])).toEqual({
      startMin: 0,
      endMin: 1440,
    });
  });
});

import { describe, expect, it } from "vitest";
import { offHours } from "./off-hours";

// 2026-12-21 = segunda (1); 2026-12-26 = sábado (6); 2026-12-27 = domingo (7)
const wh = {
  a: [
    { weekday: 1, startMin: 9 * 60, endMin: 13 * 60 },
    { weekday: 1, startMin: 14 * 60, endMin: 19 * 60 },
    { weekday: 6, startMin: 8 * 60, endMin: 13 * 60 },
  ],
  b: [{ weekday: 1, startMin: 8 * 60, endMin: 12 * 60 }],
};

describe("offHours", () => {
  it("uma pessoa: antes, almoço e depois do horário", () => {
    expect(offHours(wh, ["a"], "2026-12-21", 7 * 60, 21 * 60)).toEqual([
      { startMin: 420, endMin: 540 },
      { startMin: 780, endMin: 840 },
      { startMin: 1140, endMin: 1260 },
    ]);
  });

  it("várias pessoas: só fica de fora quando ninguém trabalha", () => {
    expect(offHours(wh, ["a", "b"], "2026-12-21", 7 * 60, 21 * 60)).toEqual([
      { startMin: 420, endMin: 480 },
      { startMin: 780, endMin: 840 },
      { startMin: 1140, endMin: 1260 },
    ]);
  });

  it("sábado à tarde e domingo inteiro", () => {
    expect(offHours(wh, ["a"], "2026-12-26", 7 * 60, 21 * 60)).toEqual([
      { startMin: 420, endMin: 480 },
      { startMin: 780, endMin: 1260 },
    ]);
    expect(offHours(wh, ["a"], "2026-12-27", 7 * 60, 21 * 60)).toEqual([
      { startMin: 420, endMin: 1260 },
    ]);
  });

  it("sem pessoas não pinta nada", () => {
    expect(offHours(wh, [], "2026-12-21", 420, 1260)).toEqual([]);
  });

  it("horário fora das horas à vista fica cortado", () => {
    expect(offHours(wh, ["b"], "2026-12-21", 9 * 60, 11 * 60)).toEqual([]);
  });
});

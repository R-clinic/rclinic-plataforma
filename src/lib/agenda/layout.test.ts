import { describe, expect, it } from "vitest";
import { assignLanes } from "./layout";

const byId = (r: ReturnType<typeof assignLanes>) =>
  Object.fromEntries(r.map((p) => [p.id, p]));

describe("assignLanes", () => {
  it("marcações seguidas ficam na mesma pista, largura total", () => {
    const r = byId(
      assignLanes([
        { id: "a", start: 480, end: 525 },
        { id: "b", start: 525, end: 570 },
      ]),
    );
    expect(r.a).toEqual({ id: "a", lane: 0, lanes: 1 });
    expect(r.b).toEqual({ id: "b", lane: 0, lanes: 1 });
  });

  it("duas sobrepostas ficam lado a lado", () => {
    const r = byId(
      assignLanes([
        { id: "a", start: 480, end: 525 },
        { id: "b", start: 495, end: 540 },
      ]),
    );
    expect(r.a.lanes).toBe(2);
    expect(r.b.lanes).toBe(2);
    expect(new Set([r.a.lane, r.b.lane])).toEqual(new Set([0, 1]));
  });

  it("reaproveita pistas livres dentro do mesmo grupo", () => {
    const r = byId(
      assignLanes([
        { id: "a", start: 480, end: 600 },
        { id: "b", start: 480, end: 510 },
        { id: "c", start: 520, end: 560 },
      ]),
    );
    expect(r.c.lane).toBe(r.b.lane);
    expect(r.a.lanes).toBe(2);
  });

  it("grupos separados não se influenciam", () => {
    const r = byId(
      assignLanes([
        { id: "a", start: 480, end: 525 },
        { id: "b", start: 495, end: 540 },
        { id: "c", start: 600, end: 645 },
      ]),
    );
    expect(r.c).toEqual({ id: "c", lane: 0, lanes: 1 });
  });
});

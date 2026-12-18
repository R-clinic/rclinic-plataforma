import { describe, expect, it } from "vitest";
import { assignLanes, limitLanes } from "./layout";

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
    expect(r.a).toMatchObject({ id: "a", lane: 0, lanes: 1 });
    expect(r.b).toMatchObject({ id: "b", lane: 0, lanes: 1 });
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
    expect(r.c).toMatchObject({ id: "c", lane: 0, lanes: 1 });
    expect(r.c.group).not.toBe(r.a.group);
  });
});

describe("limitLanes", () => {
  const five = assignLanes(
    ["a", "b", "c", "d", "e"].map((id) => ({ id, start: 600, end: 645 })),
  );

  it("com espaço, não esconde nada", () => {
    const r = limitLanes(five, 5);
    expect(r.shown).toHaveLength(5);
    expect(r.overflow).toEqual([]);
  });

  it("mostra as que cabem e junta as outras num +N", () => {
    const r = limitLanes(five, 3);
    expect(r.shown.map((p) => p.lane)).toEqual([0, 1]);
    expect(r.shown.every((p) => p.lanes === 3)).toBe(true);
    expect(r.overflow).toHaveLength(1);
    expect(r.overflow[0]).toMatchObject({ lane: 2, lanes: 3 });
    expect(r.overflow[0].ids).toHaveLength(3);
  });

  it("grupos pequenos ao lado não mudam", () => {
    const placed = assignLanes([
      ...["a", "b", "c", "d"].map((id) => ({ id, start: 600, end: 645 })),
      { id: "x", start: 700, end: 745 },
    ]);
    const r = limitLanes(placed, 2);
    expect(r.shown.find((p) => p.id === "x")).toMatchObject({ lanes: 1 });
    expect(r.overflow[0].ids).toHaveLength(3);
  });

  it("deixa sempre pelo menos uma marcação à vista", () => {
    const r = limitLanes(five, 1);
    expect(r.shown).toHaveLength(1);
    expect(r.overflow[0].ids).toHaveLength(4);
  });
});

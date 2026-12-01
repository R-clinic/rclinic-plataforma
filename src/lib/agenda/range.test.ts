import { describe, expect, it } from "vitest";
import {
  parseDateKey,
  parseStep,
  parseView,
  shiftDate,
  startOfWeek,
  viewRange,
} from "./range";

describe("parse", () => {
  it("valores por omissão seguros", () => {
    expect(parseView("xpto")).toBe("semana");
    expect(parseView("dia")).toBe("dia");
    expect(parseView("semana")).toBe("semana");
    expect(parseStep("45")).toBe(30);
    expect(parseStep("15")).toBe(15);
    expect(parseDateKey("2026-02-30", "2026-11-25")).toBe("2026-11-25");
    expect(parseDateKey("2026-12-01", "2026-11-25")).toBe("2026-12-01");
  });
});

describe("viewRange", () => {
  it("dia: de meia-noite a meia-noite de Lisboa", () => {
    const r = viewRange("dia", "2027-07-01");
    expect(r.days).toEqual(["2027-07-01"]);
    expect(r.from.toISOString()).toBe("2027-06-30T23:00:00.000Z");
    expect(r.to.toISOString()).toBe("2027-07-01T23:00:00.000Z");
  });

  it("semana: segunda a sábado", () => {
    const r = viewRange("semana", "2026-11-25");
    expect(r.days).toEqual([
      "2026-11-23",
      "2026-11-24",
      "2026-11-25",
      "2026-11-26",
      "2026-11-27",
      "2026-11-28",
    ]);
  });

  it("mês: semanas completas de segunda a domingo", () => {
    const r = viewRange("mes", "2026-11-25");
    expect(r.days[0]).toBe("2026-10-26");
    expect(r.days.at(-1)).toBe("2026-12-06");
    expect(r.days.length % 7).toBe(0);
  });

  it("dia da mudança de hora tem 23 horas", () => {
    const r = viewRange("dia", "2027-03-28");
    expect((r.to.getTime() - r.from.getTime()) / 3_600_000).toBe(23);
  });
});

describe("navegação", () => {
  it("startOfWeek devolve a segunda-feira", () => {
    expect(startOfWeek("2026-11-29")).toBe("2026-11-23");
    expect(startOfWeek("2026-11-23")).toBe("2026-11-23");
  });

  it("shiftDate por vista", () => {
    expect(shiftDate("dia", "2026-11-25", 1)).toBe("2026-11-26");
    expect(shiftDate("semana", "2026-11-25", -1)).toBe("2026-11-18");
    expect(shiftDate("mes", "2026-11-25", 1)).toBe("2026-12-25");
  });
});

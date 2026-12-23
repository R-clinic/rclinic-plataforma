import { describe, expect, it } from "vitest";
import {
  classEnd,
  classesByDay,
  classTime,
  spotsText,
  type SiteClass,
} from "./pilates-classes";

const c = (over: Partial<SiteClass>): SiteClass => ({
  id: "x",
  name: "Pilates",
  weekday: 1,
  startTime: "09:00:00",
  durationMin: 50,
  capacity: 6,
  freeSpots: 2,
  instructor: null,
  startsOn: "2026-01-01",
  ...over,
});

describe("horas", () => {
  it("mostra a hora sem zero à esquerda", () => {
    expect(classTime("09:00:00")).toBe("9:00");
    expect(classTime("18:30:00")).toBe("18:30");
  });
  it("calcula a hora de fim", () => {
    expect(classEnd("09:00:00", 50)).toBe("9:50");
    expect(classEnd("18:30:00", 45)).toBe("19:15");
  });
});

describe("spotsText", () => {
  it("diz quantos lugares há", () => {
    expect(spotsText(0)).toBe("Completa");
    expect(spotsText(1)).toBe("1 lugar livre");
    expect(spotsText(3)).toBe("3 lugares livres");
  });
});

describe("classesByDay", () => {
  it("agrupa por dia e ordena pela hora", () => {
    const days = classesByDay([
      c({ id: "b", weekday: 3, startTime: "18:00:00" }),
      c({ id: "a", weekday: 1, startTime: "19:00:00" }),
      c({ id: "c", weekday: 1, startTime: "09:00:00" }),
    ]);
    expect(days.map((d) => d.day)).toEqual(["Segunda-feira", "Quarta-feira"]);
    expect(days[0].classes.map((x) => x.id)).toEqual(["c", "a"]);
  });
  it("ignora dias inválidos", () => {
    expect(classesByDay([c({ weekday: 9 })])).toEqual([]);
  });
});

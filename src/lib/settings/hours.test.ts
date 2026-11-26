import { describe, expect, it } from "vitest";
import { parseTimeOff, parseWeeklyHours, weeklyTotalMinutes } from "./hours";

describe("parseWeeklyHours", () => {
  it("aceita manhã e tarde e ordena", () => {
    const r = parseWeeklyHours([
      { weekday: 1, start: "14:00", end: "19:00" },
      { weekday: 1, start: "09:00", end: "13:00" },
    ]);
    expect(r).toEqual({
      ok: true,
      hours: [
        { weekday: 1, start: "09:00", end: "13:00" },
        { weekday: 1, start: "14:00", end: "19:00" },
      ],
    });
    if (r.ok) expect(weeklyTotalMinutes(r.hours)).toBe(9 * 60);
  });

  it("horário vazio é válido (não trabalha)", () => {
    expect(parseWeeklyHours([])).toEqual({ ok: true, hours: [] });
  });

  it("recusa fim antes do início, horas mal escritas e sobreposições", () => {
    expect(
      parseWeeklyHours([{ weekday: 2, start: "13:00", end: "09:00" }]),
    ).toEqual({
      ok: false,
      message: "Terça: a hora de fim tem de ser depois da de início.",
    });
    expect(
      parseWeeklyHours([{ weekday: 3, start: "9h", end: "13:00" }]),
    ).toEqual({
      ok: false,
      message: "Quarta: hora inválida.",
    });
    expect(
      parseWeeklyHours([
        { weekday: 5, start: "09:00", end: "13:00" },
        { weekday: 5, start: "12:30", end: "18:00" },
      ]),
    ).toEqual({ ok: false, message: "Sexta: os períodos sobrepõem-se." });
  });

  it("períodos seguidos (13:00–13:00) não se sobrepõem", () => {
    expect(
      parseWeeklyHours([
        { weekday: 6, start: "09:00", end: "13:00" },
        { weekday: 6, start: "13:00", end: "14:00" },
      ]).ok,
    ).toBe(true);
  });
});

describe("parseTimeOff", () => {
  const base = { fromTime: "", toTime: "", reason: "Férias" };

  it("dias inteiros: do início do 1.º dia ao início do dia seguinte ao último", () => {
    const r = parseTimeOff({
      ...base,
      fromDay: "2026-08-03",
      toDay: "2026-08-07",
    });
    expect(r.ok && r.from.toISOString()).toBe("2026-08-02T23:00:00.000Z"); // verão: UTC+1
    expect(r.ok && r.to.toISOString()).toBe("2026-08-07T23:00:00.000Z");
  });

  it("atravessa a mudança de hora sem perder uma hora", () => {
    const r = parseTimeOff({
      ...base,
      fromDay: "2026-10-24",
      toDay: "2026-10-25",
    });
    expect(r.ok && r.from.toISOString()).toBe("2026-10-23T23:00:00.000Z");
    expect(r.ok && r.to.toISOString()).toBe("2026-10-26T00:00:00.000Z"); // inverno: UTC+0
  });

  it("parte do dia", () => {
    const r = parseTimeOff({
      fromDay: "2026-12-02",
      toDay: "2026-12-02",
      fromTime: "14:00",
      toTime: "16:30",
      reason: "Formação",
    });
    expect(r.ok && [r.from.toISOString(), r.to.toISOString()]).toEqual([
      "2026-12-02T14:00:00.000Z",
      "2026-12-02T16:30:00.000Z",
    ]);
  });

  it("erros claros", () => {
    expect(
      parseTimeOff({
        ...base,
        reason: "",
        fromDay: "2026-12-02",
        toDay: "2026-12-02",
      }),
    ).toMatchObject({ ok: false });
    expect(
      parseTimeOff({ ...base, fromDay: "2026-12-05", toDay: "2026-12-02" }),
    ).toEqual({
      ok: false,
      message: "O fim tem de ser depois do início.",
    });
    expect(
      parseTimeOff({
        ...base,
        fromDay: "2026-12-02",
        toDay: "2026-12-02",
        fromTime: "10:00",
      }),
    ).toEqual({ ok: false, message: "Escolhe a hora de início e a de fim." });
  });
});

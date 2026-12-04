import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonths,
  dateKeyOf,
  formatLongDate,
  formatMonth,
  formatShortMonth,
  formatTime,
  fromLocal,
  isDateKey,
  isoWeekday,
  localMinutes,
  offsetMinutes,
} from "./lisbon";

describe("fromLocal / hora de Lisboa", () => {
  it("inverno: Lisboa = UTC", () => {
    expect(fromLocal("2027-01-11", "08:00").toISOString()).toBe(
      "2027-01-11T08:00:00.000Z",
    );
  });

  it("verão: Lisboa = UTC+1", () => {
    expect(fromLocal("2027-07-01", "08:00").toISOString()).toBe(
      "2027-07-01T07:00:00.000Z",
    );
  });

  it("dias da mudança de hora (março e outubro)", () => {
    expect(fromLocal("2027-03-28", "00:00").toISOString()).toBe(
      "2027-03-28T00:00:00.000Z",
    );
    expect(fromLocal("2027-03-29", "08:00").toISOString()).toBe(
      "2027-03-29T07:00:00.000Z",
    );
    expect(fromLocal("2027-10-31", "12:00").toISOString()).toBe(
      "2027-10-31T12:00:00.000Z",
    );
    expect(fromLocal("2027-10-30", "12:00").toISOString()).toBe(
      "2027-10-30T11:00:00.000Z",
    );
  });

  it("ida e volta mantém a hora local", () => {
    for (const [d, t] of [
      ["2026-11-25", "09:15"],
      ["2027-03-29", "19:45"],
      ["2027-10-31", "08:00"],
    ]) {
      const dt = fromLocal(d, t);
      expect(dateKeyOf(dt)).toBe(d);
      expect(formatTime(dt)).toBe(t);
    }
  });

  it("offsetMinutes", () => {
    expect(offsetMinutes(new Date("2027-01-11T12:00:00Z"))).toBe(0);
    expect(offsetMinutes(new Date("2027-07-11T12:00:00Z"))).toBe(60);
  });

  it("localMinutes", () => {
    expect(localMinutes(new Date("2027-07-01T07:30:00Z"))).toBe(8 * 60 + 30);
  });
});

describe("calendário", () => {
  it("addDays atravessa meses, anos e a mudança de hora", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-28", 1)).toBe("2027-03-29");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });

  it("addMonths ajusta ao último dia do mês", () => {
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");
    expect(addMonths("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonths("2026-11-25", -1)).toBe("2026-10-25");
    expect(addMonths("2026-12-15", 1)).toBe("2027-01-15");
  });

  it("isoWeekday: 1 = segunda, 7 = domingo", () => {
    expect(isoWeekday("2026-11-23")).toBe(1);
    expect(isoWeekday("2026-11-25")).toBe(3);
    expect(isoWeekday("2026-11-29")).toBe(7);
  });

  it("isDateKey valida o formato e o dia", () => {
    expect(isDateKey("2026-11-25")).toBe(true);
    expect(isDateKey("2026-02-30")).toBe(false);
    expect(isDateKey("25-11-2026")).toBe(false);
  });

  it("formatos em português", () => {
    expect(formatLongDate("2026-11-25")).toBe("quarta-feira, 25 de novembro");
    expect(formatMonth("2026-11-25")).toBe("novembro de 2026");
    expect(formatShortMonth("2026-12-01")).toBe("dez. 2026");
  });
});

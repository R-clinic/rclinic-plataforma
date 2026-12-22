import { describe, expect, it } from "vitest";
import {
  daysBetween,
  monthOf,
  pickDay,
  shiftMonth,
  vacationTotals,
  yearMonths,
  type YearLeave,
} from "./year";

const leave = (p: Partial<YearLeave>): YearLeave => ({
  staffId: "a",
  staffName: "Ana",
  kind: "vacation",
  status: "approved",
  from: "2027-08-02",
  to: "2027-08-13",
  workingDays: 10,
  ...p,
});

describe("calendário do ano", () => {
  it("12 meses, semanas de segunda a domingo", () => {
    const months = yearMonths(2027, []);
    expect(months).toHaveLength(12);
    // 1 de janeiro de 2027 é sexta-feira: 4 espaços antes.
    expect(months[0].weeks[0].slice(0, 4)).toEqual([null, null, null, null]);
    expect(months[0].weeks[0][4]?.day).toBe(1);
    expect(months[0].weeks[0][5]?.weekend).toBe(true);
    expect(months[1].weeks.flat().filter(Boolean)).toHaveLength(28);
  });
  it("marca os dias de cada ausência; recusadas não contam", () => {
    const m = yearMonths(2027, [
      leave({}),
      leave({
        staffId: "b",
        staffName: "Rui",
        from: "2027-08-10",
        to: "2027-08-10",
        status: "pending",
      }),
      leave({
        staffId: "c",
        from: "2027-08-11",
        to: "2027-08-11",
        status: "rejected",
      }),
    ])[7];
    const day = (d: number) => m.weeks.flat().find((x) => x?.day === d)!;
    expect(day(1).leaves).toHaveLength(0);
    expect(day(2).leaves).toHaveLength(1);
    expect(day(10).leaves.map((l) => l.staffName)).toEqual(["Ana", "Rui"]);
    expect(day(11).leaves).toHaveLength(1);
  });
  it("total de férias por pessoa", () => {
    expect(
      vacationTotals(2027, [
        leave({}),
        leave({
          status: "pending",
          workingDays: 3,
          from: "2027-12-20",
          to: "2027-12-22",
        }),
        leave({ kind: "sick", workingDays: 5 }),
        leave({ from: "2026-12-28", to: "2027-01-02", workingDays: 4 }),
      ]),
    ).toEqual([{ staffId: "a", name: "Ana", approved: 10, pending: 3 }]);
  });
});

describe("escolher as datas no calendário", () => {
  it("1.º toque = primeiro dia, 2.º = último", () => {
    let s = { from: "2027-07-01", to: "2027-07-01", waiting: false };
    s = pickDay(s, "2027-07-05");
    expect(s).toEqual({ from: "2027-07-05", to: "2027-07-05", waiting: true });
    s = pickDay(s, "2027-07-09");
    expect(s).toEqual({ from: "2027-07-05", to: "2027-07-09", waiting: false });
  });
  it("tocar antes do primeiro dia recomeça; o mesmo dia fecha num só dia", () => {
    let s = { from: "2027-07-05", to: "2027-07-05", waiting: true };
    s = pickDay(s, "2027-07-02");
    expect(s).toEqual({ from: "2027-07-02", to: "2027-07-02", waiting: true });
    s = pickDay(s, "2027-07-02");
    expect(s).toEqual({ from: "2027-07-02", to: "2027-07-02", waiting: false });
  });
  it("com a escolha feita, um toque novo começa outra", () => {
    const s = pickDay(
      { from: "2027-07-01", to: "2027-07-05", waiting: false },
      "2027-08-10",
    );
    expect(s).toEqual({ from: "2027-08-10", to: "2027-08-10", waiting: true });
  });
  it("um mês de cada vez e mudar de mês entre anos", () => {
    const m = monthOf("2027-08", [leave({})]);
    expect(m.key).toBe("2027-08");
    expect(m.weeks.flat().filter((d) => d?.leaves.length)).toHaveLength(12);
    expect(shiftMonth("2027-12", 1)).toBe("2028-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
    expect(daysBetween("2027-07-01", "2027-07-05")).toBe(5);
    expect(daysBetween("2027-03-27", "2027-03-29")).toBe(3); // mudança de hora
  });
});

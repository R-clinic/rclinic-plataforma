import { describe, expect, it } from "vitest";
import { vacationTotals, yearMonths, type YearLeave } from "./year";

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

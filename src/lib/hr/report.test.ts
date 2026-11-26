import { describe, expect, it } from "vitest";
import { monthDays, monthlyReport, reportCsv } from "./report";

describe("monthlyReport", () => {
  const staff = [
    {
      id: "s1",
      name: "Ana; Silva",
      hours: [1, 2, 3, 4, 5].flatMap((weekday) => [
        { weekday, start: "09:00", end: "13:00" },
        { weekday, start: "14:00", end: "18:00" },
      ]),
    },
  ];

  it("horas previstas sem fins de semana, feriados nem ausências", () => {
    // Dezembro 2026: 23 dias úteis (seg–sex); 8/12 fechado; férias 28–31/12 (4 dias úteis).
    const rows = monthlyReport({
      days: monthDays("2026-12"),
      staff,
      closures: ["2026-12-08"],
      leaves: [
        {
          staffId: "s1",
          kind: "vacation",
          from: "2026-12-28",
          to: "2026-12-31",
        },
      ],
      events: [
        { staffId: "s1", kind: "in", at: "2026-12-01T09:00:00Z" },
        { staffId: "s1", kind: "out", at: "2026-12-01T17:30:00Z" },
        { staffId: "s1", kind: "in", at: "2026-12-02T09:00:00Z" },
      ],
    });
    expect(rows[0]).toMatchObject({
      expectedMin: (23 - 1 - 4) * 8 * 60,
      workedMin: 8 * 60 + 30,
      daysWorked: 1,
      daysMissingOut: 1,
      leaveDays: { vacation: 4 },
    });
    expect(rows[0].diffMin).toBe(rows[0].workedMin - rows[0].expectedMin);
  });

  it("CSV com ponto e vírgula e vírgula decimal", () => {
    const csv = reportCsv("2026-12", [
      {
        staffId: "s1",
        name: "Ana; Silva",
        workedMin: 90,
        expectedMin: 120,
        diffMin: -30,
        daysWorked: 1,
        daysMissingOut: 0,
        leaveDays: { sick: 2 },
      },
    ]);
    const [head, line] = csv.split("\r\n");
    expect(head.startsWith("Mês;Pessoa;Horas feitas")).toBe(true);
    expect(line).toBe('2026-12;"Ana; Silva";1,50;2,00;-0,50;1;0;0;2;0;0;0;0;0');
  });
});

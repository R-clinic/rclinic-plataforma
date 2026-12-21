import { describe, expect, it } from "vitest";
import {
  type OccupancyStaff,
  freestHours,
  halfHoursText,
  noShowShare,
  occupancyCsv,
  occupancyGrid,
  occupancyLevel,
  occupancyRate,
  occupancyTotals,
  pctText,
} from "./occupancy";

const staff = (o: Partial<OccupancyStaff>): OccupancyStaff => ({
  staff_id: "s",
  staff_name: "Ana",
  color: "#1f5fa8",
  sort: 0,
  slots: 0,
  busy: 0,
  off: 0,
  due: 0,
  no_show: 0,
  cancelled_late: 0,
  ...o,
});

describe("ocupação", () => {
  it("parte ocupada e taxa de faltas", () => {
    expect(occupancyRate(30, 40)).toBe(0.75);
    expect(occupancyRate(0, 0)).toBeNull();
    expect(occupancyRate(5, 4)).toBe(1);
    expect(noShowShare(1, 20)).toBe(0.05);
    expect(noShowShare(0, 0)).toBeNull();
  });

  it("textos", () => {
    expect(halfHoursText(25)).toBe("12,5 h");
    expect(halfHoursText(24)).toBe("12 h");
    expect(pctText(0.637)).toBe("64 %");
    expect(pctText(null)).toBe("—");
  });

  it("níveis de cor", () => {
    expect(occupancyLevel(null)).toBe("none");
    expect(occupancyLevel(0.3)).toBe("low");
    expect(occupancyLevel(0.5)).toBe("mid");
    expect(occupancyLevel(0.8)).toBe("high");
  });

  it("totais da clínica", () => {
    const t = occupancyTotals([
      staff({ slots: 40, busy: 30, due: 18, no_show: 2, cancelled_late: 2 }),
      staff({ slots: 20, busy: 6, off: 4, due: 2 }),
    ]);
    expect(t.slots).toBe(60);
    expect(t.free).toBe(24);
    expect(t.rate).toBe(0.6);
    expect(t.noShow).toBe(0.1);
    expect(t.off).toBe(4);
    expect(t.lateCancel).toBeCloseTo(2 / 22);
  });

  it("grelha só com os dias e horas que têm horário", () => {
    const g = occupancyGrid([
      { weekday: 1, hour: 9, slots: 4, busy: 4 },
      { weekday: 1, hour: 10, slots: 4, busy: 1 },
      { weekday: 3, hour: 10, slots: 2, busy: 0 },
    ]);
    expect(g.hours).toEqual([9, 10]);
    expect(g.rows.map((r) => r.label)).toEqual(["Seg", "Qua"]);
    expect(g.rows[0].cells.map((c) => c.rate)).toEqual([1, 0.25]);
    expect(g.rows[1].cells[0].rate).toBeNull();
  });

  it("horas com mais vagas", () => {
    const f = freestHours([
      { weekday: 1, hour: 9, slots: 4, busy: 4 },
      { weekday: 1, hour: 10, slots: 4, busy: 1 },
      { weekday: 5, hour: 17, slots: 6, busy: 0 },
    ]);
    expect(f.map((x) => x.label)).toEqual(["Sex 17h–18h", "Seg 10h–11h"]);
    expect(f[0].free).toBe(6);
  });

  it("CSV com ; e vírgula decimal", () => {
    const csv = occupancyCsv([
      staff({ staff_name: "Ana; R", slots: 41, busy: 30, due: 3, no_show: 1 }),
    ]);
    const [head, row] = csv.split("\n");
    expect(head.split(";")[0]).toBe("Profissional");
    expect(row).toBe('"Ana; R";20,5;15;5,5;73,2;0;3;1;33,3;0');
  });
});

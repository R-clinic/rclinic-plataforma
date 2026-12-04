import { describe, expect, it } from "vitest";
import { fromLocal } from "@/lib/time/lisbon";
import {
  buildColumns,
  classHours,
  occupancyLabel,
  type AgendaClass,
} from "./agenda";

const cls = (
  id: string,
  day: string,
  start: string,
  end: string,
  extra: Partial<AgendaClass> = {},
): AgendaClass => ({
  id,
  startsAt: fromLocal(day, start).toISOString(),
  endsAt: fromLocal(day, end).toISOString(),
  name: "Pilates",
  room: "Estúdio",
  instructor: "Ana",
  capacity: 8,
  booked: 6,
  cancelled: false,
  staffId: "s1",
  resourceId: "r1",
  color: "#083050",
  ...extra,
});

describe("agenda do Pilates", () => {
  it("semana: uma coluna por dia, com a hora de Lisboa", () => {
    const cols = buildColumns(
      [
        cls("a", "2026-12-07", "18:00", "18:50"),
        cls("b", "2026-12-09", "10:00", "10:50"),
      ],
      { mode: "week", days: ["2026-12-07", "2026-12-08", "2026-12-09"] },
    );
    expect(cols.map((c) => c.items.length)).toEqual([1, 0, 1]);
    expect(cols[0].items[0].startMin).toBe(18 * 60);
    expect(cols[0].items[0].endMin).toBe(18 * 60 + 50);
  });

  it("aulas à mesma hora ficam lado a lado", () => {
    const [col] = buildColumns(
      [
        cls("a", "2026-12-07", "18:00", "18:50"),
        cls("b", "2026-12-07", "18:00", "18:50", { staffId: "s2" }),
      ],
      { mode: "week", days: ["2026-12-07"] },
    );
    expect(col.items.map((i) => [i.lane, i.lanes])).toEqual([
      [0, 2],
      [1, 2],
    ]);
  });

  it("dia: colunas por instrutor ou por sala (só os desse dia)", () => {
    const list = [
      cls("a", "2026-12-07", "18:00", "18:50", {
        instructor: "Rita",
        staffId: "s2",
      }),
      cls("b", "2026-12-07", "19:00", "19:50", {
        room: "Ginásio",
        resourceId: "r2",
      }),
      cls("c", "2026-12-08", "19:00", "19:50", {
        instructor: "Zé",
        staffId: "s3",
      }),
    ];
    expect(
      buildColumns(list, { mode: "staff", days: ["2026-12-07"] }).map(
        (c) => c.label,
      ),
    ).toEqual(["Ana", "Rita"]);
    expect(
      buildColumns(list, { mode: "room", days: ["2026-12-07"] }).map(
        (c) => c.label,
      ),
    ).toEqual(["Estúdio", "Ginásio"]);
  });

  it("horas: 8–20 por omissão, alargadas pelas aulas", () => {
    expect(classHours([])).toEqual({ startMin: 480, endMin: 1200 });
    expect(
      classHours([{ startMin: 7 * 60 + 30, endMin: 20 * 60 + 50 }]),
    ).toEqual({
      startMin: 420,
      endMin: 1260,
    });
  });

  it("ocupação", () => {
    expect(occupancyLabel({ booked: 6, capacity: 8, cancelled: false })).toBe(
      "6/8",
    );
    expect(occupancyLabel({ booked: 8, capacity: 8, cancelled: false })).toBe(
      "8/8 cheia",
    );
    expect(occupancyLabel({ booked: 0, capacity: 8, cancelled: true })).toBe(
      "Cancelada",
    );
  });
});

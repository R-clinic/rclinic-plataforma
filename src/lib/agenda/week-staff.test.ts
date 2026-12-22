import { describe, expect, it } from "vitest";
import { defaultMobileDay, weekStaffColumns } from "./week-staff";
import { parseWeekSplit } from "./range";

describe("semana com uma coluna por profissional", () => {
  const days = ["2026-12-21", "2026-12-22"];
  const items = [
    { id: "a1", dateKey: "2026-12-21", staffId: "ana" },
    { id: "a2", dateKey: "2026-12-22", staffId: "bruno" },
    { id: "a3", dateKey: "2026-12-22", staffId: "outra" },
  ];
  const blocks = [
    { id: "b1", dateKey: "2026-12-22", staffId: "ana" },
    { id: "b2", dateKey: "2026-12-22", staffId: null },
  ];
  const cols = weekStaffColumns(days, ["ana", "bruno"], items, blocks);

  it("uma coluna por dia × pessoa, pela ordem", () => {
    expect(cols.map((c) => `${c.day}/${c.staffId}/${c.first}`)).toEqual([
      "2026-12-21/ana/true",
      "2026-12-21/bruno/false",
      "2026-12-22/ana/true",
      "2026-12-22/bruno/false",
    ]);
  });
  it("cada coluna só com o que é dessa pessoa nesse dia", () => {
    expect(cols.map((c) => c.items.map((a) => a.id))).toEqual([
      ["a1"],
      [],
      [],
      ["a2"],
    ]);
    expect(cols[2].blocks.map((b) => b.id)).toEqual(["b1"]);
    expect(cols.flatMap((c) => c.blocks)).toHaveLength(1);
  });
  it("telemóvel abre no dia de hoje, se for desta semana", () => {
    expect(defaultMobileDay(days, "2026-12-22")).toBe("2026-12-22");
    expect(defaultMobileDay(days, "2027-01-05")).toBe("2026-12-21");
  });
  it("por omissão a semana fica como sempre (todos juntos)", () => {
    expect(parseWeekSplit(undefined)).toBe("juntos");
    expect(parseWeekSplit("profissional")).toBe("profissional");
    expect(parseWeekSplit("x")).toBe("juntos");
  });
});

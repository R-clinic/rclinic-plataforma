import { describe, expect, it } from "vitest";
import { evolutionMeasures, niceScale } from "./evolution";
import type { ClinicalEntry } from "./types";

const e = (at: string, vas: number | null, amp?: number) =>
  ({
    id: at,
    kind: "reassessment",
    created_at: at,
    pain_vas: vas,
    data:
      amp === undefined
        ? {}
        : {
            fields: [
              { id: "amp", label: "Amplitude", type: "number", unit: "graus" },
            ],
            answers: { amp },
          },
  }) as unknown as ClinicalEntry;

describe("evolutionMeasures", () => {
  it("EVA e medidas em número, por data, só com 2+ valores", () => {
    const m = evolutionMeasures([
      e("2026-10-15T10:00:00Z", 3, 110),
      e("2026-10-01T10:00:00Z", 7, 80),
      e("2026-10-08T10:00:00Z", null),
    ]);
    expect(m.map((x) => x.label)).toEqual(["Dor (EVA)", "Amplitude"]);
    expect(m[0].points.map((p) => p.value)).toEqual([7, 3]);
    expect(m[1].unit).toBe("graus");
  });
  it("um só valor não chega para um gráfico", () => {
    expect(evolutionMeasures([e("2026-10-01T10:00:00Z", 5)])).toEqual([]);
  });
});

describe("niceScale", () => {
  it("limites redondos a partir de 0", () => {
    expect(niceScale([80, 110])).toEqual({ min: 0, max: 150, step: 50 });
    expect(niceScale([2, 4]).min).toBe(0);
  });
});

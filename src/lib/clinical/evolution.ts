import type { ClinicalEntry } from "./types";

export type Measure = {
  key: string;
  label: string;
  unit: string;
  /** Escala fixa (EVA 0–10) ou automática. */
  fixed?: { min: number; max: number };
  points: { at: string; value: number; kind: ClinicalEntry["kind"] }[];
};

/**
 * Medidas com pelo menos 2 valores ao longo do tempo: a dor (EVA) e as perguntas
 * em número dos modelos (ex.: amplitude em graus), por ordem de data.
 */
export function evolutionMeasures(entries: ClinicalEntry[]): Measure[] {
  const sorted = [...entries].sort((a, b) =>
    a.created_at.localeCompare(b.created_at),
  );
  const map = new Map<string, Measure>();
  const vas: Measure = {
    key: "vas",
    label: "Dor (EVA)",
    unit: "/10",
    fixed: { min: 0, max: 10 },
    points: [],
  };
  for (const e of sorted) {
    if (e.pain_vas !== null)
      vas.points.push({ at: e.created_at, value: e.pain_vas, kind: e.kind });
    const answers = e.data?.answers ?? {};
    for (const f of e.data?.fields ?? []) {
      const v = answers[f.id];
      if (f.type !== "number" || typeof v !== "number") continue;
      const key = `${f.id}|${f.label}`;
      if (!map.has(key))
        map.set(key, { key, label: f.label, unit: f.unit ?? "", points: [] });
      map.get(key)!.points.push({ at: e.created_at, value: v, kind: e.kind });
    }
  }
  return [vas, ...map.values()].filter((m) => m.points.length >= 2);
}

/** Limites "redondos" para o eixo (0 incluído quando os valores são positivos). */
export function niceScale(values: number[]): {
  min: number;
  max: number;
  step: number;
} {
  const lo = Math.min(0, ...values);
  const hi = Math.max(...values, lo + 1);
  const raw = (hi - lo) / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  return {
    min: Math.floor(lo / step) * step,
    max: Math.ceil(hi / step) * step,
    step,
  };
}

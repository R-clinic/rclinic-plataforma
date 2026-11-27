import { addDays, addMonths, isDateKey } from "@/lib/time/lisbon";

/** Repetir: todas as semanas, de 2 em 2 semanas ou todos os meses (mesmo dia). */
export type Frequency = "weekly" | "biweekly" | "monthly";

export const FREQUENCY_LABEL: Record<Frequency, string> = {
  weekly: "Todas as semanas",
  biweekly: "De 2 em 2 semanas",
  monthly: "Todos os meses",
};

/** Máximo de marcações criadas de uma vez (uma por semana durante um ano). */
export const MAX_SERIES = 52;

export function isFrequency(v: unknown): v is Frequency {
  return v === "weekly" || v === "biweekly" || v === "monthly";
}

/**
 * Dias da série, do primeiro até "até" (inclusive). Nos meses, um dia 31 que não
 * existe passa para o último dia do mês (como faz o calendário).
 */
export function seriesDates(
  first: string,
  freq: Frequency,
  until: string,
): string[] {
  if (!isDateKey(first) || !isDateKey(until) || until < first) return [];
  const out: string[] = [];
  for (let i = 0; out.length < MAX_SERIES; i++) {
    const d =
      freq === "weekly"
        ? addDays(first, 7 * i)
        : freq === "biweekly"
          ? addDays(first, 14 * i)
          : addMonths(first, i);
    if (d > until) break;
    out.push(d);
  }
  return out;
}

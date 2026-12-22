import {
  addDays,
  addMonths,
  formatLongDate,
  formatMonth,
  isDateKey,
} from "@/lib/time/lisbon";
import { startOfWeek } from "@/lib/agenda/range";

export type ReportPeriod = "dia" | "semana" | "mes" | "ano" | "intervalo";
export const PERIODS: { id: ReportPeriod; label: string }[] = [
  { id: "dia", label: "Dia" },
  { id: "semana", label: "Semana" },
  { id: "mes", label: "Mês" },
  { id: "ano", label: "Ano" },
  { id: "intervalo", label: "Intervalo" },
];

export type ReportRange = {
  period: ReportPeriod;
  from: string;
  to: string;
  label: string;
  /** Data de referência do período anterior/seguinte (null no intervalo). */
  prev: string | null;
  next: string | null;
};

const MAX_DAYS = 731;

function short(d: string) {
  return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
}

/** Período do relatório a partir dos parâmetros do endereço (dias em hora de Lisboa). */
export function reportRange(
  params: { periodo?: string; data?: string; de?: string; ate?: string },
  today: string,
): ReportRange {
  const period: ReportPeriod = PERIODS.some((p) => p.id === params.periodo)
    ? (params.periodo as ReportPeriod)
    : "mes";
  const ref = params.data && isDateKey(params.data) ? params.data : today;

  switch (period) {
    case "dia":
      return {
        period,
        from: ref,
        to: ref,
        label: formatLongDate(ref),
        prev: addDays(ref, -1),
        next: addDays(ref, 1),
      };
    case "semana": {
      const from = startOfWeek(ref);
      const to = addDays(from, 6);
      return {
        period,
        from,
        to,
        label: `Semana de ${short(from)} a ${short(to)}`,
        prev: addDays(from, -7),
        next: addDays(from, 7),
      };
    }
    case "ano": {
      const y = ref.slice(0, 4);
      return {
        period,
        from: `${y}-01-01`,
        to: `${y}-12-31`,
        label: `Ano de ${y}`,
        prev: `${Number(y) - 1}-01-01`,
        next: `${Number(y) + 1}-01-01`,
      };
    }
    case "intervalo": {
      let from =
        params.de && isDateKey(params.de) ? params.de : addDays(today, -29);
      let to = params.ate && isDateKey(params.ate) ? params.ate : today;
      if (to < from) [from, to] = [to, from];
      if (daysBetween(from, to) > MAX_DAYS) from = addDays(to, -MAX_DAYS);
      return {
        period,
        from,
        to,
        label: `De ${short(from)} a ${short(to)}`,
        prev: null,
        next: null,
      };
    }
    default: {
      const from = `${ref.slice(0, 7)}-01`;
      const to = addDays(addMonths(from, 1), -1);
      const m = formatMonth(from);
      return {
        period: "mes",
        from,
        to,
        label: m.charAt(0).toUpperCase() + m.slice(1),
        prev: addMonths(from, -1),
        next: addMonths(from, 1),
      };
    }
  }
}

export function daysBetween(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
      86_400_000,
  );
}

/**
 * Período anterior para comparar. Num período a decorrer compara-se só até ao
 * mesmo ponto (ex.: 1–22 de dezembro com 1–22 de novembro), para não pôr um mês
 * a meio ao lado de um mês completo. No intervalo, os mesmos dias logo antes.
 */
export function previousRange(
  r: ReportRange,
  today: string,
): { from: string; to: string; label: string; partial: boolean } {
  let from: string;
  let to: string;
  if (r.period === "intervalo" || !r.prev) {
    const len = daysBetween(r.from, r.to);
    to = addDays(r.from, -1);
    from = addDays(to, -len);
  } else {
    const p = reportRange({ periodo: r.period, data: r.prev }, today);
    from = p.from;
    to = p.to;
  }
  const partial = r.period !== "intervalo" && r.from <= today && today < r.to;
  if (partial) {
    const cut = addDays(from, daysBetween(r.from, today));
    if (cut < to) to = cut;
  }
  return {
    from,
    to,
    label: from === to ? short(from) : `${short(from)} a ${short(to)}`,
    partial,
  };
}

/** Diferença em relação ao período anterior: "+12 %", "−5 %", "igual"; null sem base. */
export function changeText(now: number, before: number): string | null {
  if (before === 0) return now === 0 ? "igual" : null;
  const pct = Math.round(((now - before) / before) * 100);
  if (pct === 0) return "igual";
  return `${pct > 0 ? "+" : "−"}${Math.abs(pct)} %`;
}

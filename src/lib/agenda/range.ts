import {
  addDays,
  addMonths,
  fromLocal,
  isDateKey,
  isoWeekday,
} from "@/lib/time/lisbon";

export type AgendaView = "dia" | "semana" | "mes";
export type AgendaStep = 15 | 30 | 60;
export type AgendaColumns = "profissional" | "sala";

export function parseView(v: unknown): AgendaView {
  // Por omissão abre a semana (pedido do Rodrigo, 2026-12-01).
  return v === "dia" || v === "mes" ? v : "semana";
}

export function parseDateKey(v: unknown, today: string): string {
  return typeof v === "string" && isDateKey(v) ? v : today;
}

export function parseStep(v: unknown): AgendaStep {
  const n = Number(v);
  return n === 15 || n === 60 ? n : 30;
}

export function parseColumns(v: unknown): AgendaColumns {
  return v === "sala" ? "sala" : "profissional";
}

/** Semana: todos juntos em cada dia (como sempre) ou uma coluna por profissional em cada dia. */
export type WeekSplit = "juntos" | "profissional";

export function parseWeekSplit(v: unknown): WeekSplit {
  return v === "profissional" ? "profissional" : "juntos";
}

export function startOfWeek(dateKey: string): string {
  return addDays(dateKey, 1 - isoWeekday(dateKey));
}

export type AgendaRange = {
  /** Dias mostrados (dia: 1; semana: segunda a sábado; mês: semanas completas). */
  days: string[];
  /** Intervalo de instantes a pedir à base de dados [from, to). */
  from: Date;
  to: Date;
};

export function viewRange(view: AgendaView, dateKey: string): AgendaRange {
  if (view === "dia") {
    return {
      days: [dateKey],
      from: fromLocal(dateKey),
      to: fromLocal(addDays(dateKey, 1)),
    };
  }
  if (view === "semana") {
    const monday = startOfWeek(dateKey);
    const days = Array.from({ length: 6 }, (_, i) => addDays(monday, i));
    return { days, from: fromLocal(monday), to: fromLocal(addDays(monday, 7)) };
  }
  const first = `${dateKey.slice(0, 7)}-01`;
  const last = addDays(addMonths(first, 1), -1);
  const gridStart = startOfWeek(first);
  const gridEnd = addDays(startOfWeek(last), 7); // exclusivo
  const days: string[] = [];
  for (let d = gridStart; d < gridEnd; d = addDays(d, 1)) days.push(d);
  return { days, from: fromLocal(gridStart), to: fromLocal(gridEnd) };
}

/** Avançar/recuar um período (dia, semana ou mês). */
export function shiftDate(
  view: AgendaView,
  dateKey: string,
  n: number,
): string {
  if (view === "dia") return addDays(dateKey, n);
  if (view === "semana") return addDays(dateKey, 7 * n);
  return addMonths(dateKey, n);
}

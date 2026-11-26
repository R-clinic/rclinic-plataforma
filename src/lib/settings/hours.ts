import { addDays, fromLocal, isDateKey } from "@/lib/time/lisbon";

/** Um intervalo de trabalho num dia da semana (1 = segunda … 7 = domingo). */
export type HoursInterval = { weekday: number; start: string; end: string };

export const WEEKDAYS = [
  { n: 1, label: "Segunda" },
  { n: 2, label: "Terça" },
  { n: 3, label: "Quarta" },
  { n: 4, label: "Quinta" },
  { n: 5, label: "Sexta" },
  { n: 6, label: "Sábado" },
  { n: 7, label: "Domingo" },
] as const;

export const MAX_INTERVALS_PER_DAY = 3;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/**
 * Valida o horário semanal. Devolve os intervalos ordenados ou a primeira
 * mensagem de erro (com o dia da semana, para a pessoa saber onde corrigir).
 */
export function parseWeeklyHours(
  rows: HoursInterval[],
): { ok: true; hours: HoursInterval[] } | { ok: false; message: string } {
  const label = (n: number) =>
    WEEKDAYS.find((w) => w.n === n)?.label ?? `Dia ${n}`;
  const clean = rows
    .map((r) => ({
      weekday: Number(r.weekday),
      start: String(r.start ?? "").slice(0, 5),
      end: String(r.end ?? "").slice(0, 5),
    }))
    .sort((a, b) => a.weekday - b.weekday || a.start.localeCompare(b.start));

  for (const r of clean) {
    if (!Number.isInteger(r.weekday) || r.weekday < 1 || r.weekday > 7)
      return { ok: false, message: "Dia da semana inválido." };
    if (!TIME.test(r.start) || !TIME.test(r.end))
      return { ok: false, message: `${label(r.weekday)}: hora inválida.` };
    if (toMin(r.start) >= toMin(r.end))
      return {
        ok: false,
        message: `${label(r.weekday)}: a hora de fim tem de ser depois da de início.`,
      };
  }
  for (const w of WEEKDAYS) {
    const day = clean.filter((r) => r.weekday === w.n);
    if (day.length > MAX_INTERVALS_PER_DAY)
      return {
        ok: false,
        message: `${w.label}: no máximo ${MAX_INTERVALS_PER_DAY} períodos.`,
      };
    for (let i = 1; i < day.length; i++) {
      if (toMin(day[i].start) < toMin(day[i - 1].end))
        return { ok: false, message: `${w.label}: os períodos sobrepõem-se.` };
    }
  }
  return { ok: true, hours: clean };
}

/** Total de horas por semana (para mostrar ao lado do horário). */
export function weeklyTotalMinutes(hours: HoursInterval[]): number {
  return hours.reduce((acc, h) => acc + toMin(h.end) - toMin(h.start), 0);
}

export type TimeOffInput = {
  fromDay: string;
  toDay: string;
  /** Vazio = dia inteiro. */
  fromTime: string;
  toTime: string;
  reason: string;
};

/**
 * Ausência → período real (hora de Lisboa, com mudança de hora tratada).
 * Dias inteiros: do início do primeiro dia ao início do dia a seguir ao último.
 */
export function parseTimeOff(
  input: TimeOffInput,
):
  | { ok: true; from: Date; to: Date; reason: string }
  | { ok: false; message: string } {
  const reason = input.reason.trim().replace(/\s+/g, " ");
  if (reason.length < 2 || reason.length > 120)
    return { ok: false, message: "Escreve o motivo (ex.: férias, formação)." };
  if (!isDateKey(input.fromDay) || !isDateKey(input.toDay))
    return { ok: false, message: "Escolhe as datas." };
  const partial = Boolean(input.fromTime || input.toTime);
  if (partial && (!TIME.test(input.fromTime) || !TIME.test(input.toTime)))
    return { ok: false, message: "Escolhe a hora de início e a de fim." };
  const from = fromLocal(input.fromDay, partial ? input.fromTime : "00:00");
  const to = partial
    ? fromLocal(input.toDay, input.toTime)
    : fromLocal(addDays(input.toDay, 1), "00:00");
  if (to <= from)
    return { ok: false, message: "O fim tem de ser depois do início." };
  if (to.getTime() - from.getTime() > 366 * 24 * 3600_000)
    return { ok: false, message: "No máximo um ano de cada vez." };
  return { ok: true, from, to, reason };
}

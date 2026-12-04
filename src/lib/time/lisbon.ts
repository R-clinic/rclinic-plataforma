/**
 * Datas e horas na hora de Lisboa, independentemente do fuso do computador
 * ou do servidor (a Vercel corre em UTC).
 *
 * "dateKey" = dia no calendário de Lisboa, no formato AAAA-MM-DD.
 */
export const TZ = "Europe/Lisbon";

const partsFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

export type LocalParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

export function toLocalParts(date: Date): LocalParts {
  const p: Record<string, number> = {};
  for (const { type, value } of partsFmt.formatToParts(date)) {
    if (type !== "literal") p[type] = Number(value);
  }
  return {
    year: p.year,
    month: p.month,
    day: p.day,
    hour: p.hour,
    minute: p.minute,
    second: p.second,
  };
}

const pad = (n: number) => String(n).padStart(2, "0");

export function dateKeyOf(date: Date): string {
  const p = toLocalParts(date);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

export function isDateKey(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/** Diferença (em minutos) entre a hora de Lisboa e UTC nesse instante (0 ou 60). */
export function offsetMinutes(date: Date): number {
  const p = toLocalParts(date);
  const asUtc = Date.UTC(
    p.year,
    p.month - 1,
    p.day,
    p.hour,
    p.minute,
    p.second,
  );
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

/** Dia + hora de Lisboa → instante real. Ex.: ("2027-03-29", "08:00") → 07:00 UTC. */
export function fromLocal(dateKey: string, time = "00:00"): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const first = offsetMinutes(new Date(guess));
  let t = guess - first * 60000;
  const second = offsetMinutes(new Date(t));
  if (second !== first) t = guess - second * 60000;
  return new Date(t);
}

/** Soma dias a um dia do calendário (sem problemas de mudança de hora). */
export function addDays(dateKey: string, n: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

/** Soma meses, mantendo o dia quando possível (31 jan + 1 mês → 28/29 fev). */
export function addMonths(dateKey: string, n: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + n, 1));
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  return `${target.getUTCFullYear()}-${pad(target.getUTCMonth() + 1)}-${pad(Math.min(d, lastDay))}`;
}

/** 1 = segunda … 7 = domingo. */
export function isoWeekday(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return wd === 0 ? 7 : wd;
}

/** Minutos desde a meia-noite de Lisboa. */
export function localMinutes(date: Date): number {
  const p = toLocalParts(date);
  return p.hour * 60 + p.minute;
}

export function formatTime(date: Date): string {
  const p = toLocalParts(date);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

export function minutesToTime(min: number): string {
  return `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
}

const longFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
});
const monthFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "UTC",
  month: "long",
  year: "numeric",
});
const shortMonthFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "UTC",
  month: "short",
});
const shortWeekdayFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "UTC",
  weekday: "short",
});

function keyToUtcDate(dateKey: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/** "quarta-feira, 25 de novembro" */
export function formatLongDate(dateKey: string): string {
  return longFmt.format(keyToUtcDate(dateKey));
}

/** "novembro de 2026" */
export function formatMonth(dateKey: string): string {
  return monthFmt.format(keyToUtcDate(dateKey));
}

/** "nov. 2026" */
export function formatShortMonth(dateKey: string): string {
  return `${shortMonthFmt.format(keyToUtcDate(dateKey))} ${dateKey.slice(0, 4)}`;
}

/** "seg" */
export function formatShortWeekday(dateKey: string): string {
  return shortWeekdayFmt.format(keyToUtcDate(dateKey)).replace(".", "");
}

export function dayOfMonth(dateKey: string): number {
  return Number(dateKey.slice(8, 10));
}

/**
 * Horário das turmas de Pilates no site: agrupar por dia da semana e textos dos lugares.
 * Os dados vêm de `site_pilates_classes()` (só turmas, lotação e lugares livres; nunca alunos).
 */

export type SiteClass = {
  id: string;
  name: string;
  /** 1 = segunda … 7 = domingo. */
  weekday: number;
  /** «HH:MM:SS» (hora de Lisboa). */
  startTime: string;
  durationMin: number;
  capacity: number;
  freeSpots: number;
  instructor: string | null;
  /** Turma nova que ainda não começou (AAAA-MM-DD). */
  /** Dia em que começa, só se ainda não começou. */
  startsOn: string | null;
};

export const WEEKDAY_NAMES = [
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
  "Domingo",
] as const;

/** «09:00:00» → «9:00». */
export function classTime(t: string): string {
  const [h, m] = t.split(":");
  return `${Number(h)}:${(m ?? "00").padStart(2, "0")}`;
}

/** Hora de fim («9:00» + 50 min → «9:50»). */
export function classEnd(t: string, minutes: number): string {
  const [h, m] = t.split(":").map(Number);
  const total = (h * 60 + (m || 0) + minutes) % (24 * 60);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** Texto dos lugares para lugar fixo. */
export function spotsText(free: number): string {
  if (free <= 0) return "Completa";
  return free === 1 ? "1 lugar livre" : `${free} lugares livres`;
}

/** Turmas por dia da semana (só os dias com turmas, pela ordem da semana). */
export function classesByDay(
  classes: SiteClass[],
): { weekday: number; day: string; classes: SiteClass[] }[] {
  const out: { weekday: number; day: string; classes: SiteClass[] }[] = [];
  for (const c of [...classes].sort(
    (a, b) =>
      a.weekday - b.weekday ||
      a.startTime.localeCompare(b.startTime) ||
      a.name.localeCompare(b.name, "pt"),
  )) {
    if (c.weekday < 1 || c.weekday > 7) continue;
    let g = out.at(-1);
    if (!g || g.weekday !== c.weekday) {
      g = {
        weekday: c.weekday,
        day: WEEKDAY_NAMES[c.weekday - 1],
        classes: [],
      };
      out.push(g);
    }
    g.classes.push(c);
  }
  return out;
}

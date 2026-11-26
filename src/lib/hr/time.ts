import { dateKeyOf } from "@/lib/time/lisbon";

export type ClockKind = "in" | "out" | "break_start" | "break_end";
export type ClockEvent = { kind: ClockKind; at: string; voided?: boolean };

export const CLOCK_LABELS: Record<ClockKind, string> = {
  in: "Entrada",
  out: "Saída",
  break_start: "Início de pausa",
  break_end: "Fim de pausa",
};

/** O que se pode registar a seguir, conforme o último registo do dia. */
export function nextKinds(last: ClockKind | null): ClockKind[] {
  switch (last) {
    case "in":
    case "break_end":
      return ["out", "break_start"];
    case "break_start":
      return ["break_end"];
    default:
      return ["in"];
  }
}

export type DayTotal = {
  day: string;
  workedMin: number;
  breakMin: number;
  /** Entrou e não saiu (ou pausa sem fim): o dia está incompleto. */
  open: boolean;
};

/**
 * Minutos trabalhados por dia (hora de Lisboa). Ignora registos anulados.
 * `now` só conta para o dia que ainda está aberto (hoje).
 */
export function dayTotals(events: ClockEvent[], now?: Date): DayTotal[] {
  const valid = events
    .filter((e) => !e.voided)
    .sort((a, b) => a.at.localeCompare(b.at));
  const byDay = new Map<string, ClockEvent[]>();
  for (const e of valid) {
    const k = dateKeyOf(new Date(e.at));
    (byDay.get(k) ?? byDay.set(k, []).get(k)!).push(e);
  }
  const out: DayTotal[] = [];
  for (const [day, list] of [...byDay.entries()].sort()) {
    let worked = 0;
    let brk = 0;
    let workingSince: number | null = null;
    let breakSince: number | null = null;
    for (const e of list) {
      const t = new Date(e.at).getTime();
      if (e.kind === "in" || e.kind === "break_end") {
        if (e.kind === "break_end" && breakSince !== null)
          brk += t - breakSince;
        breakSince = null;
        workingSince = t;
      } else if (e.kind === "out" || e.kind === "break_start") {
        if (workingSince !== null) worked += t - workingSince;
        workingSince = null;
        if (e.kind === "break_start") breakSince = t;
      }
    }
    const open = workingSince !== null || breakSince !== null;
    if (open && now && dateKeyOf(now) === day && workingSince !== null) {
      worked += now.getTime() - workingSince;
    }
    out.push({
      day,
      workedMin: Math.round(worked / 60000),
      breakMin: Math.round(brk / 60000),
      open,
    });
  }
  return out;
}

/** 425 → "7 h 05" */
export function formatMinutes(min: number): string {
  const sign = min < 0 ? "−" : "";
  const m = Math.abs(Math.round(min));
  return `${sign}${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
}

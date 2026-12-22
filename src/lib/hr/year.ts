import type { LeaveKind, LeaveStatus } from "./leave";

export type YearLeave = {
  staffId: string;
  staffName: string;
  kind: LeaveKind;
  status: LeaveStatus;
  from: string;
  to: string;
  workingDays?: number;
};

export type YearDay = {
  key: string;
  day: number;
  weekend: boolean;
  leaves: YearLeave[];
};

export type YearMonth = {
  key: string;
  /** Semanas de segunda a domingo; null = dia de outro mês. */
  weeks: (YearDay | null)[][];
};

const pad = (n: number) => String(n).padStart(2, "0");

/** Só os pedidos que contam nos calendários (aprovados ou por aprovar). */
function activeLeaves(leaves: YearLeave[]) {
  return leaves.filter(
    (l) => l.status === "approved" || l.status === "pending",
  );
}

function buildMonth(year: number, m: number, active: YearLeave[]): YearMonth {
  const days = new Date(Date.UTC(year, m, 0)).getUTCDate();
  const firstWd = (new Date(Date.UTC(year, m - 1, 1)).getUTCDay() + 6) % 7; // seg = 0
  const cells: (YearDay | null)[] = Array(firstWd).fill(null);
  for (let d = 1; d <= days; d++) {
    const key = `${year}-${pad(m)}-${pad(d)}`;
    const wd = (firstWd + d - 1) % 7;
    cells.push({
      key,
      day: d,
      weekend: wd >= 5,
      leaves: active.filter((l) => l.from <= key && l.to >= key),
    });
  }
  while (cells.length % 7) cells.push(null);
  const weeks: (YearDay | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return { key: `${year}-${pad(m)}`, weeks };
}

/**
 * Os 12 meses de um ano, semana a semana, com as ausências de cada dia
 * (só pedidos aprovados ou por aprovar; os recusados/cancelados não contam).
 */
export function yearMonths(year: number, leaves: YearLeave[]): YearMonth[] {
  const active = activeLeaves(leaves);
  const out: YearMonth[] = [];
  for (let m = 1; m <= 12; m++) out.push(buildMonth(year, m, active));
  return out;
}

/** Um só mês (`monthKey` = "AAAA-MM"), com as mesmas regras do calendário do ano. */
export function monthOf(monthKey: string, leaves: YearLeave[]): YearMonth {
  const [y, m] = monthKey.split("-").map(Number);
  return buildMonth(y, m, activeLeaves(leaves));
}

/** Mês seguinte/anterior de "AAAA-MM". */
export function shiftMonth(monthKey: string, n: number): string {
  const [y, m] = monthKey.split("-").map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${pad((t % 12) + 1)}`;
}

/**
 * Escolher as datas a tocar no calendário: o 1.º toque marca o primeiro dia,
 * o 2.º o último. Tocar antes do primeiro dia recomeça a partir daí; com as
 * duas datas escolhidas, um toque novo começa outra escolha.
 */
export type RangePick = { from: string; to: string; waiting: boolean };

export function pickDay(state: RangePick, key: string): RangePick {
  if (!state.waiting || key < state.from)
    return { from: key, to: key, waiting: true };
  return { from: state.from, to: key, waiting: false };
}

/** N.º de dias de calendário entre duas datas (inclusive). */
export function daysBetween(from: string, to: string): number {
  return (
    Math.round(
      (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
        86400000,
    ) + 1
  );
}

/** Férias do ano por pessoa: dias úteis aprovados e por aprovar (pedidos que começam nesse ano). */
export function vacationTotals(year: number, leaves: YearLeave[]) {
  const by = new Map<
    string,
    { staffId: string; name: string; approved: number; pending: number }
  >();
  for (const l of leaves) {
    if (l.kind !== "vacation" || !l.from.startsWith(String(year))) continue;
    if (l.status !== "approved" && l.status !== "pending") continue;
    const row = by.get(l.staffId) ?? {
      staffId: l.staffId,
      name: l.staffName,
      approved: 0,
      pending: 0,
    };
    row[l.status === "approved" ? "approved" : "pending"] += l.workingDays ?? 0;
    by.set(l.staffId, row);
  }
  return [...by.values()].sort((a, b) => a.name.localeCompare(b.name));
}

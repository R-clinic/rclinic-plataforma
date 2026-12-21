/**
 * Relatório de ocupação: contas sobre o que `report_occupancy` devolve (em meias horas).
 * Ocupação = meias horas do horário com marcação ou aula ÷ meias horas do horário
 * (sem dias fechados, ausências e bloqueios). Taxa de faltas = faltas ÷ marcações que
 * deviam ter acontecido (chegou, concluída ou faltou).
 */

export type OccupancyStaff = {
  staff_id: string;
  staff_name: string;
  color: string;
  sort: number;
  /** Meias horas do horário disponíveis (sem ausências/bloqueios). */
  slots: number;
  /** Dessas, as ocupadas. */
  busy: number;
  /** Meias horas do horário tiradas por ausências ou bloqueios. */
  off: number;
  due: number;
  no_show: number;
  cancelled_late: number;
};

export type OccupancyCell = {
  weekday: number;
  hour: number;
  slots: number;
  busy: number;
};
export type OccupancyWeek = { week: string; slots: number; busy: number };

export type OccupancyReport = {
  staff: OccupancyStaff[];
  grid: OccupancyCell[];
  weeks: OccupancyWeek[];
};

/** Parte ocupada (0–1), ou null sem horário. */
export function occupancyRate(busy: number, slots: number): number | null {
  return slots > 0 ? Math.min(1, busy / slots) : null;
}

/** Taxa de faltas (0–1), ou null sem marcações passadas. */
export function noShowShare(noShow: number, due: number): number | null {
  return due > 0 ? noShow / due : null;
}

/** «12 h» / «12,5 h» a partir de meias horas. */
export function halfHoursText(n: number): string {
  return `${(n / 2).toLocaleString("pt-PT")} h`;
}

/** «64 %» (ou «—»). */
export function pctText(v: number | null): string {
  return v === null ? "—" : `${Math.round(v * 100)} %`;
}

/** Nível de cor da ocupação: baixa (< 50 %), média (50–80 %) e alta (≥ 80 %). */
export function occupancyLevel(
  v: number | null,
): "none" | "low" | "mid" | "high" {
  if (v === null) return "none";
  if (v >= 0.8) return "high";
  if (v >= 0.5) return "mid";
  return "low";
}

/** Totais da clínica (todos os profissionais da lista). */
export function occupancyTotals(staff: OccupancyStaff[]) {
  const t = staff.reduce(
    (a, s) => ({
      slots: a.slots + s.slots,
      busy: a.busy + s.busy,
      off: a.off + s.off,
      due: a.due + s.due,
      no_show: a.no_show + s.no_show,
      cancelled_late: a.cancelled_late + s.cancelled_late,
    }),
    { slots: 0, busy: 0, off: 0, due: 0, no_show: 0, cancelled_late: 0 },
  );
  return {
    ...t,
    free: t.slots - t.busy,
    rate: occupancyRate(t.busy, t.slots),
    noShow: noShowShare(t.no_show, t.due),
    lateCancel: noShowShare(t.cancelled_late, t.due + t.cancelled_late),
  };
}

export const WEEKDAYS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

/**
 * Grelha dia da semana × hora: só os dias e as horas que têm horário.
 * Cada célula com a ocupação (ou null onde ninguém trabalha).
 */
export function occupancyGrid(cells: OccupancyCell[]) {
  const hours = [...new Set(cells.map((c) => c.hour))].sort((a, b) => a - b);
  const days = [...new Set(cells.map((c) => c.weekday))].sort((a, b) => a - b);
  const at = new Map(cells.map((c) => [`${c.weekday}:${c.hour}`, c]));
  return {
    hours,
    rows: days.map((d) => ({
      weekday: d,
      label: WEEKDAYS[d - 1] ?? String(d),
      cells: hours.map((h) => {
        const c = at.get(`${d}:${h}`);
        return {
          hour: h,
          slots: c?.slots ?? 0,
          busy: c?.busy ?? 0,
          rate: c ? occupancyRate(c.busy, c.slots) : null,
        };
      }),
    })),
  };
}

/** As horas com mais espaço livre (meias horas livres), para saber onde há vagas. */
export function freestHours(cells: OccupancyCell[], n = 3) {
  return cells
    .filter((c) => c.slots - c.busy > 0)
    .sort(
      (a, b) =>
        b.slots - b.busy - (a.slots - a.busy) ||
        a.weekday - b.weekday ||
        a.hour - b.hour,
    )
    .slice(0, n)
    .map((c) => ({
      label: `${WEEKDAYS[c.weekday - 1]} ${c.hour}h–${c.hour + 1}h`,
      free: c.slots - c.busy,
      rate: occupancyRate(c.busy, c.slots),
    }));
}

/** CSV (`;`, vírgula decimal) da ocupação por profissional. */
export function occupancyCsv(staff: OccupancyStaff[]): string {
  const n = (v: number) => (v / 2).toLocaleString("pt-PT");
  const p = (v: number | null) =>
    v === null ? "" : (Math.round(v * 1000) / 10).toLocaleString("pt-PT");
  const rows = [
    [
      "Profissional",
      "Horas do horário",
      "Horas ocupadas",
      "Horas livres",
      "Ocupação %",
      "Horas de ausência/bloqueio",
      "Marcações passadas",
      "Faltas",
      "Taxa de faltas %",
      "Desmarcações tardias",
    ],
    ...staff.map((s) => [
      s.staff_name,
      n(s.slots),
      n(s.busy),
      n(s.slots - s.busy),
      p(occupancyRate(s.busy, s.slots)),
      n(s.off),
      String(s.due),
      String(s.no_show),
      p(noShowShare(s.no_show, s.due)),
      String(s.cancelled_late),
    ]),
  ];
  return rows
    .map((r) =>
      r
        .map((c) => (/[;"\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c))
        .join(";"),
    )
    .join("\n");
}

import { addDays, isoWeekday } from "@/lib/time/lisbon";
import { dayTotals, type ClockEvent } from "./time";
import { LEAVE_LABELS, type LeaveKind } from "./leave";

export type ReportStaff = {
  id: string;
  name: string;
  /** Horário semanal: dia da semana (1–7) → intervalos "HH:MM". */
  hours: { weekday: number; start: string; end: string }[];
};
export type ReportLeave = {
  staffId: string;
  kind: LeaveKind;
  from: string;
  to: string;
};

export type ReportRow = {
  staffId: string;
  name: string;
  workedMin: number;
  expectedMin: number;
  diffMin: number;
  daysWorked: number;
  daysMissingOut: number;
  leaveDays: Partial<Record<LeaveKind, number>>;
};

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/**
 * Resumo do mês por pessoa: horas feitas (ponto) vs. horas previstas (horário),
 * sem contar dias de clínica fechada nem dias de ausência aprovada.
 * Os dias de ausência contam-se em dias de trabalho (segundo o horário da pessoa).
 */
export function monthlyReport(input: {
  days: string[];
  staff: ReportStaff[];
  closures: string[];
  leaves: ReportLeave[];
  events: (ClockEvent & { staffId: string })[];
}): ReportRow[] {
  const closed = new Set(input.closures);
  return input.staff.map((s) => {
    const mine = input.events.filter((e) => e.staffId === s.id);
    const totals = dayTotals(mine);
    const workedMin = totals.reduce((a, t) => a + t.workedMin, 0);
    const leaveDays: Partial<Record<LeaveKind, number>> = {};
    let expectedMin = 0;
    for (const d of input.days) {
      const dayMin = s.hours
        .filter((h) => h.weekday === isoWeekday(d))
        .reduce((a, h) => a + toMin(h.end) - toMin(h.start), 0);
      if (dayMin === 0 || closed.has(d)) continue;
      const leave = input.leaves.find(
        (l) => l.staffId === s.id && l.from <= d && l.to >= d,
      );
      if (leave) {
        leaveDays[leave.kind] = (leaveDays[leave.kind] ?? 0) + 1;
        continue;
      }
      expectedMin += dayMin;
    }
    return {
      staffId: s.id,
      name: s.name,
      workedMin,
      expectedMin,
      diffMin: workedMin - expectedMin,
      daysWorked: totals.filter((t) => t.workedMin > 0).length,
      daysMissingOut: totals.filter((t) => t.open).length,
      leaveDays,
    };
  });
}

/** Dias do mês "AAAA-MM". */
export function monthDays(month: string): string[] {
  const first = `${month}-01`;
  const out: string[] = [];
  for (let d = first; d.startsWith(month); d = addDays(d, 1)) out.push(d);
  return out;
}

/** CSV para o contabilista (separador ";" e vírgula decimal, como o Excel em Portugal). */
export function reportCsv(month: string, rows: ReportRow[]): string {
  const h = (m: number) => (m / 60).toFixed(2).replace(".", ",");
  const kinds = Object.keys(LEAVE_LABELS) as LeaveKind[];
  const esc = (v: string) =>
    /[";\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  const header = [
    "Mês",
    "Pessoa",
    "Horas feitas",
    "Horas previstas",
    "Diferença",
    "Dias com ponto",
    "Dias sem saída",
    ...kinds.map((k) => `${LEAVE_LABELS[k]} (dias)`),
  ];
  const lines = rows.map((r) =>
    [
      month,
      esc(r.name),
      h(r.workedMin),
      h(r.expectedMin),
      h(r.diffMin),
      String(r.daysWorked),
      String(r.daysMissingOut),
      ...kinds.map((k) => String(r.leaveDays[k] ?? 0)),
    ].join(";"),
  );
  return [header.join(";"), ...lines].join("\r\n") + "\r\n";
}

/** Linhas devolvidas por `report_activity` e os totais que o ecrã mostra. */
export type ApptRow = {
  staff_id: string;
  staff_name: string;
  discipline: string;
  status: string;
  source: string;
  n: number;
  minutes: number;
  value_cents: number;
};
export type PilatesRow = {
  staff_id: string;
  staff_name: string;
  sessions: number;
  cancelled: number;
  attended: number;
  no_show: number;
  booked: number;
};
export type PaymentRow = {
  kind: string;
  method: string;
  n: number;
  amount_cents: number;
};
export type DayRow = { day: string; n: number; value_cents: number };
export type ReportData = {
  appointments: ApptRow[];
  pilates: PilatesRow[];
  payments: PaymentRow[];
  new_clients: number;
  days: DayRow[];
};

/** Contas de uma linha da tabela (área, profissional ou total). */
export type Tally = {
  /** Realizadas: chegou ou concluída. */
  done: number;
  /** Ainda por acontecer ou por fechar (pendente/confirmada). */
  open: number;
  noShow: number;
  cancelledOnTime: number;
  cancelledLate: number;
  online: number;
  /** Minutos das realizadas. */
  minutes: number;
  /** Valor das realizadas pelo preçário (preço − desconto). */
  valueCents: number;
};

const DONE = new Set(["arrived", "completed"]);
const OPEN = new Set(["pending", "confirmed"]);

export function emptyTally(): Tally {
  return {
    done: 0,
    open: 0,
    noShow: 0,
    cancelledOnTime: 0,
    cancelledLate: 0,
    online: 0,
    minutes: 0,
    valueCents: 0,
  };
}

function add(t: Tally, r: ApptRow) {
  if (DONE.has(r.status)) {
    t.done += r.n;
    t.minutes += r.minutes;
    t.valueCents += r.value_cents;
  } else if (OPEN.has(r.status)) t.open += r.n;
  else if (r.status === "no_show") t.noShow += r.n;
  else if (r.status === "cancelled_on_time") t.cancelledOnTime += r.n;
  else if (r.status === "cancelled_late") t.cancelledLate += r.n;
  if (r.source === "portal") t.online += r.n;
}

/** Taxa de faltas: faltas ÷ (realizadas + faltas). */
export function noShowRate(t: Tally): number | null {
  const base = t.done + t.noShow;
  return base ? t.noShow / base : null;
}

export function summarize(data: ReportData) {
  const total = emptyTally();
  const byDiscipline = new Map<string, Tally>();
  const byStaff = new Map<string, { name: string; tally: Tally }>();
  for (const r of data.appointments) {
    add(total, r);
    if (!byDiscipline.has(r.discipline))
      byDiscipline.set(r.discipline, emptyTally());
    add(byDiscipline.get(r.discipline)!, r);
    if (!byStaff.has(r.staff_id))
      byStaff.set(r.staff_id, { name: r.staff_name, tally: emptyTally() });
    add(byStaff.get(r.staff_id)!.tally, r);
  }
  const pilatesByStaff = new Map(data.pilates.map((p) => [p.staff_id, p]));
  const staffIds = new Set([...byStaff.keys(), ...pilatesByStaff.keys()]);
  const staff = [...staffIds]
    .map((id) => ({
      id,
      name: byStaff.get(id)?.name ?? pilatesByStaff.get(id)!.staff_name,
      tally: byStaff.get(id)?.tally ?? emptyTally(),
      pilates: pilatesByStaff.get(id) ?? null,
    }))
    .sort(
      (a, b) =>
        b.tally.valueCents - a.tally.valueCents || a.name.localeCompare(b.name),
    );

  const pilates = data.pilates.reduce(
    (s, p) => ({
      sessions: s.sessions + p.sessions,
      cancelled: s.cancelled + p.cancelled,
      attended: s.attended + p.attended,
      noShow: s.noShow + p.no_show,
    }),
    { sessions: 0, cancelled: 0, attended: 0, noShow: 0 },
  );
  const paymentsCents = data.payments.reduce((s, p) => s + p.amount_cents, 0);

  return {
    total,
    disciplines: [...byDiscipline.entries()]
      .map(([name, tally]) => ({ name, tally }))
      .sort(
        (a, b) => b.tally.done - a.tally.done || a.name.localeCompare(b.name),
      ),
    staff,
    pilates,
    paymentsCents,
    payments: data.payments,
    newClients: data.new_clients,
  };
}

export type Summary = ReturnType<typeof summarize>;

export const PAYMENT_KIND_LABEL: Record<string, string> = {
  pilates_monthly: "Mensalidades de Pilates",
  pilates_single: "Aulas avulsas de Pilates",
  pilates_adjustment: "Acerto anual de Pilates",
  product: "Produtos",
  other: "Outros",
};
export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  cash: "Numerário",
  mbway: "MB WAY",
  card: "Cartão",
  transfer: "Transferência",
  other: "Outro",
  mb_reference: "Referência Multibanco",
};

function csvCell(v: string | number) {
  const s = String(v);
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV (separador ";", como o Excel em português) por profissional e por área. */
export function reportCsv(label: string, s: Summary): string {
  const euros = (c: number) => (c / 100).toFixed(2).replace(".", ",");
  const head = [
    "Realizadas",
    "Horas",
    "Faltas",
    "Canceladas a tempo",
    "Canceladas tarde",
    "Por realizar",
    "Online",
    "Valor (€)",
  ];
  const cells = (t: Tally) => [
    t.done,
    (t.minutes / 60).toFixed(1).replace(".", ","),
    t.noShow,
    t.cancelledOnTime,
    t.cancelledLate,
    t.open,
    t.online,
    euros(t.valueCents),
  ];
  const lines: (string | number)[][] = [
    [`Relatório Rclinic — ${label}`],
    [],
    ["Profissional", ...head, "Aulas de Pilates", "Presenças Pilates"],
    ...s.staff.map((r) => [
      r.name,
      ...cells(r.tally),
      r.pilates?.sessions ?? 0,
      r.pilates?.attended ?? 0,
    ]),
    ["Total", ...cells(s.total), s.pilates.sessions, s.pilates.attended],
    [],
    ["Especialidade", ...head],
    ...s.disciplines.map((d) => [d.name, ...cells(d.tally)]),
    [],
    ["Pagamentos registados", "Forma", "N.º", "Valor (€)"],
    ...s.payments.map((p) => [
      PAYMENT_KIND_LABEL[p.kind] ?? p.kind,
      PAYMENT_METHOD_LABEL[p.method] ?? p.method,
      p.n,
      euros(p.amount_cents),
    ]),
    [],
    ["Clientes novos", s.newClients],
  ];
  return lines.map((l) => l.map(csvCell).join(";")).join("\r\n");
}

/** Evolução no período: por dia (até 62 dias) ou por mês. */
export function timeline(
  days: DayRow[],
  from: string,
  to: string,
): { key: string; n: number; valueCents: number }[] {
  const span =
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
    86_400_000;
  if (span < 1) return [];
  const byMonth = span > 62;
  const out = new Map<string, { key: string; n: number; valueCents: number }>();
  for (const d of days) {
    const key = byMonth ? d.day.slice(0, 7) : d.day;
    const row = out.get(key) ?? { key, n: 0, valueCents: 0 };
    row.n += d.n;
    row.valueCents += d.value_cents;
    out.set(key, row);
  }
  return [...out.values()].sort((a, b) => a.key.localeCompare(b.key));
}

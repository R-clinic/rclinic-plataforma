/**
 * Margem por especialidade e por profissional, a partir de `report_margins` (só o administrador).
 *
 * Valores de gestão (não são as contas oficiais):
 *  - Receita das consultas = valor do preçário (preço − desconto) das realizadas («Chegou»/«Concluída»).
 *  - Receita do Pilates = o que se recebeu nesse mês (mensalidades, avulsas, acertos), repartido
 *    pelos instrutores conforme os minutos de aula que deram nesse mês.
 *  - Custo de cada profissional: mensal (o mês todo, se estiver em vigor) ou por sessão (× consultas
 *    realizadas + aulas dadas). Quem trabalha em várias especialidades: reparte-se pelos minutos.
 *  - Outras despesas = despesas do mês sem pessoal/prestadores e sem amortizações, juros e imposto.
 */
import { formatEuros } from "@/lib/money";
import { addMonths } from "@/lib/time/lisbon";

export type CostKind = "monthly" | "per_session";
export const COST_KINDS: { id: CostKind; label: string; short: string }[] = [
  { id: "monthly", label: "Por mês (salário com encargos)", short: "/mês" },
  { id: "per_session", label: "Por sessão (prestador)", short: "/sessão" },
];
/** «1 500,00 € /mês» */
export const costText = (kind: CostKind, cents: number) =>
  `${formatEuros(cents)} ${COST_KINDS.find((k) => k.id === kind)!.short}`;
export const isCostKind = (v: unknown): v is CostKind =>
  v === "monthly" || v === "per_session";

export type MarginsData = {
  work: {
    staff_id: string;
    staff_name: string;
    discipline: string;
    month: string;
    appts: number;
    appt_minutes: number;
    value_cents: number;
    classes: number;
    class_minutes: number;
  }[];
  pilates_revenue: { month: string; amount_cents: number }[];
  costs: {
    staff_id: string;
    staff_name: string;
    kind: CostKind;
    amount_cents: number;
    starts_on: string;
    ends_on: string | null;
  }[];
  expenses: { month: string; staff_cents: number; other_cents: number }[];
};

export type MarginRow = {
  key: string;
  name: string;
  revenue: number;
  cost: number;
  margin: number;
  /** Margem ÷ receita (null sem receita). */
  pct: number | null;
  minutes: number;
  sessions: number;
};

export type Margins = {
  disciplines: MarginRow[];
  staff: (MarginRow & {
    disciplines: string[];
    /** Trabalhou sem custo registado. */
    noCost: boolean;
    /** Receita por hora de trabalho. */
    perHour: number | null;
  })[];
  total: MarginRow;
  /** Pilates recebido em meses sem aulas dadas (não se consegue repartir). */
  pilatesUnassigned: number;
  /** Despesas do EBITDA sem pessoal (renda, luz…). */
  otherExpenses: number;
  /** Pessoal + prestadores registados nas despesas, para comparar com os custos daqui. */
  staffExpenses: number;
  /** Margem − outras despesas. */
  result: number;
};

const NO_ACTIVITY = "Sem atividade no período";
const pct = (m: number, r: number) => (r > 0 ? m / r : null);

function costActive(
  c: { starts_on: string; ends_on: string | null },
  month: string,
) {
  return c.starts_on <= month && (c.ends_on === null || c.ends_on >= month);
}

/** Margens dos meses pedidos (primeiro dia de cada mês). */
export function computeMargins(data: MarginsData, months: string[]): Margins {
  const inPeriod = new Set(months);
  const work = data.work.filter((w) => inPeriod.has(w.month));

  const disc = new Map<string, MarginRow>();
  const staff = new Map<string, Margins["staff"][number]>();
  const row = (key: string, name: string): MarginRow => ({
    key,
    name,
    revenue: 0,
    cost: 0,
    margin: 0,
    pct: null,
    minutes: 0,
    sessions: 0,
  });
  const discRow = (name: string) => {
    let r = disc.get(name);
    if (!r) disc.set(name, (r = row(name, name)));
    return r;
  };
  const staffRow = (id: string, name: string) => {
    let r = staff.get(id);
    if (!r)
      staff.set(
        id,
        (r = {
          ...row(id, name),
          disciplines: [],
          noCost: false,
          perHour: null,
        }),
      );
    return r;
  };

  let pilatesUnassigned = 0;
  for (const month of months) {
    const mWork = work.filter((w) => w.month === month);
    const classMinutes = mWork.reduce((a, w) => a + w.class_minutes, 0);
    const pilates =
      data.pilates_revenue.find((p) => p.month === month)?.amount_cents ?? 0;
    if (pilates > 0 && classMinutes === 0) pilatesUnassigned += pilates;

    // Receita e minutos.
    for (const w of mWork) {
      const share =
        classMinutes > 0
          ? Math.round((pilates * w.class_minutes) / classMinutes)
          : 0;
      const revenue = w.value_cents + share;
      const minutes = w.appt_minutes + w.class_minutes;
      const sessions = w.appts + w.classes;
      for (const r of [
        discRow(w.discipline),
        staffRow(w.staff_id, w.staff_name),
      ]) {
        r.revenue += revenue;
        r.minutes += minutes;
        r.sessions += sessions;
      }
      const s = staff.get(w.staff_id)!;
      if (!s.disciplines.includes(w.discipline))
        s.disciplines.push(w.discipline);
    }

    // Custos de cada pessoa nesse mês, repartidos pelas especialidades pelos minutos.
    const byStaff = new Map<string, typeof mWork>();
    for (const w of mWork)
      byStaff.set(w.staff_id, [...(byStaff.get(w.staff_id) ?? []), w]);
    const withCost = new Set<string>();
    for (const c of data.costs) {
      if (!costActive(c, month)) continue;
      withCost.add(c.staff_id);
      const rows = byStaff.get(c.staff_id) ?? [];
      const sessions = rows.reduce((a, w) => a + w.appts + w.classes, 0);
      const cost =
        c.kind === "monthly" ? c.amount_cents : c.amount_cents * sessions;
      if (cost === 0) continue;
      staffRow(c.staff_id, c.staff_name).cost += cost;
      const minutes = rows.reduce(
        (a, w) => a + w.appt_minutes + w.class_minutes,
        0,
      );
      if (minutes === 0) {
        discRow(NO_ACTIVITY).cost += cost;
        continue;
      }
      // Partes inteiras: a última leva o que sobra dos arredondamentos.
      let left = cost;
      rows.forEach((w, i) => {
        const part =
          i === rows.length - 1
            ? left
            : Math.round((cost * (w.appt_minutes + w.class_minutes)) / minutes);
        left -= part;
        discRow(w.discipline).cost += part;
      });
    }
    for (const id of byStaff.keys())
      if (!withCost.has(id)) staff.get(id)!.noCost = true;
  }

  const finish = <T extends MarginRow>(r: T): T => {
    r.margin = r.revenue - r.cost;
    r.pct = pct(r.margin, r.revenue);
    return r;
  };
  const disciplines = [...disc.values()]
    .map(finish)
    .sort((a, b) =>
      a.name === NO_ACTIVITY
        ? 1
        : b.name === NO_ACTIVITY
          ? -1
          : b.revenue - a.revenue,
    );
  const staffRows = [...staff.values()]
    .map((s) => {
      finish(s);
      s.perHour =
        s.minutes > 0 ? Math.round((s.revenue * 60) / s.minutes) : null;
      return s;
    })
    .sort((a, b) => b.revenue - a.revenue || a.name.localeCompare(b.name));

  const total = finish({
    ...row("total", "Total"),
    revenue: disciplines.reduce((a, r) => a + r.revenue, 0),
    cost: disciplines.reduce((a, r) => a + r.cost, 0),
    minutes: disciplines.reduce((a, r) => a + r.minutes, 0),
    sessions: disciplines.reduce((a, r) => a + r.sessions, 0),
  });
  const exp = data.expenses.filter((e) => inPeriod.has(e.month));
  const otherExpenses = exp.reduce((a, e) => a + e.other_cents, 0);
  return {
    disciplines,
    staff: staffRows,
    total,
    pilatesUnassigned,
    otherExpenses,
    staffExpenses: exp.reduce((a, e) => a + e.staff_cents, 0),
    result: total.margin - otherExpenses,
  };
}

/** Custo em vigor de cada pessoa num mês (para a lista de custos). */
export function currentCost<
  T extends { startsOn: string; endsOn: string | null },
>(costs: T[], month: string): T | undefined {
  return costs.find(
    (c) => c.startsOn <= month && (c.endsOn === null || c.endsOn >= month),
  );
}

/** Mês seguinte ao último (para sugerir «a partir de»). */
export const nextMonth = (month: string) => addMonths(month, 1);

/** CSV (Excel em português): especialidades e profissionais. */
export function marginsCsv(m: Margins, label: string): string {
  const eur = (c: number) => (c / 100).toFixed(2).replace(".", ",");
  const p = (v: number | null) =>
    v === null ? "" : (v * 100).toFixed(1).replace(".", ",");
  const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const lines = [
    q(`Margens — ${label}`),
    "",
    "Especialidade;Receita;Custo da equipa;Margem;Margem %",
    ...m.disciplines.map(
      (r) =>
        `${q(r.name)};${eur(r.revenue)};${eur(r.cost)};${eur(r.margin)};${p(r.pct)}`,
    ),
    `Total;${eur(m.total.revenue)};${eur(m.total.cost)};${eur(m.total.margin)};${p(m.total.pct)}`,
    `Outras despesas;;;${eur(-m.otherExpenses)};`,
    `Resultado estimado;;;${eur(m.result)};`,
    "",
    "Profissional;Receita;Custo;Margem;Margem %;Horas;Receita por hora",
    ...m.staff.map(
      (r) =>
        `${q(r.name)};${eur(r.revenue)};${eur(r.cost)};${eur(r.margin)};${p(r.pct)};${(r.minutes / 60).toFixed(1).replace(".", ",")};${r.perHour === null ? "" : eur(r.perHour)}`,
    ),
  ];
  return lines.join("\r\n");
}

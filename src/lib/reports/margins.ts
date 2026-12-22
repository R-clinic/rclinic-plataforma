/**
 * Margem por especialidade e por profissional, a partir de `report_margins` (só o administrador).
 *
 * Valores de gestão (não são as contas oficiais):
 *  - Receita das consultas = valor do preçário (preço − desconto) das realizadas («Chegou»/«Concluída»).
 *  - Receita do Pilates = o que se recebeu nesse mês (mensalidades, avulsas, acertos), repartido
 *    pelos instrutores conforme os minutos de aula que deram nesse mês.
 *  - Custo de cada profissional: mensal (o mês todo, se estiver em vigor), por sessão (× consultas
 *    realizadas + aulas dadas) ou comissão (percentagem do valor das consultas realizadas, mesmo
 *    as que estão por pagar; o Pilates não conta). Quem trabalha em várias especialidades: o
 *    mensal e o por sessão repartem-se pelos minutos, a comissão pelo valor de cada uma.
 *  - Outras despesas = despesas do mês sem pessoal/prestadores e sem amortizações, juros e imposto.
 */
import { formatEuros } from "@/lib/money";
import { addMonths } from "@/lib/time/lisbon";

export type CostKind = "monthly" | "per_session" | "percent";
export const COST_KINDS: { id: CostKind; label: string; short: string }[] = [
  { id: "monthly", label: "Por mês (salário com encargos)", short: "/mês" },
  { id: "per_session", label: "Por sessão (prestador)", short: "/sessão" },
  {
    id: "percent",
    label: "Comissão (% das consultas)",
    short: "das consultas",
  },
];
/** Percentagem máxima de uma comissão, em centésimas (100 %). */
export const MAX_PERCENT_BP = 10000;
/** «40 %», «37,5 %» (a comissão guarda-se em centésimas: 4000 = 40 %). */
export const percentText = (bp: number) =>
  `${(bp / 100).toLocaleString("pt-PT", { maximumFractionDigits: 2 })} %`;
/** «1 500,00 € /mês», «15,00 € /sessão», «40 % das consultas» */
export const costText = (kind: CostKind, amount: number) =>
  `${kind === "percent" ? percentText(amount) : formatEuros(amount)} ${COST_KINDS.find((k) => k.id === kind)!.short}`;
export const isCostKind = (v: unknown): v is CostKind =>
  v === "monthly" || v === "per_session" || v === "percent";
/** Comissão (cêntimos) de um valor com uma percentagem em centésimas. */
export const commissionOf = (valueCents: number, bp: number) =>
  Math.round((valueCents * bp) / 10000);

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
      const value = rows.reduce((a, w) => a + w.value_cents, 0);
      const cost =
        c.kind === "monthly"
          ? c.amount_cents
          : c.kind === "per_session"
            ? c.amount_cents * sessions
            : commissionOf(value, c.amount_cents);
      if (cost === 0) continue;
      staffRow(c.staff_id, c.staff_name).cost += cost;
      // Comissão: reparte-se pelo valor das consultas; o resto pelos minutos.
      const weight = (w: (typeof rows)[number]) =>
        c.kind === "percent" ? w.value_cents : w.appt_minutes + w.class_minutes;
      const totalWeight = rows.reduce((a, w) => a + weight(w), 0);
      if (totalWeight === 0) {
        discRow(NO_ACTIVITY).cost += cost;
        continue;
      }
      // Partes inteiras: a última leva o que sobra dos arredondamentos.
      let left = cost;
      rows.forEach((w, i) => {
        const part =
          i === rows.length - 1
            ? left
            : Math.round((cost * weight(w)) / totalWeight);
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

export type CommissionMonth = {
  month: string;
  appts: number;
  valueCents: number;
  bp: number;
  commissionCents: number;
};
export type CommissionRow = {
  staffId: string;
  name: string;
  appts: number;
  valueCents: number;
  commissionCents: number;
  /** Percentagem, se foi a mesma em todos os meses (null = mudou a meio do período). */
  bp: number | null;
  months: CommissionMonth[];
};

/**
 * Comissões do período: para quem tem uma comissão em vigor, o valor das consultas
 * realizadas em cada mês (mesmo as que estão por pagar) × a percentagem desse mês.
 * Mês a mês, porque a percentagem pode mudar; o Pilates não conta. Sem consultas no
 * período, a pessoa não aparece.
 */
export function computeCommissions(
  data: MarginsData,
  months: string[],
): CommissionRow[] {
  const rows = new Map<string, CommissionRow>();
  for (const month of months)
    for (const c of data.costs) {
      if (c.kind !== "percent" || !costActive(c, month)) continue;
      const work = data.work.filter(
        (w) => w.month === month && w.staff_id === c.staff_id,
      );
      const appts = work.reduce((a, w) => a + w.appts, 0);
      const valueCents = work.reduce((a, w) => a + w.value_cents, 0);
      let r = rows.get(c.staff_id);
      if (!r)
        rows.set(
          c.staff_id,
          (r = {
            staffId: c.staff_id,
            name: c.staff_name,
            appts: 0,
            valueCents: 0,
            commissionCents: 0,
            bp: c.amount_cents,
            months: [],
          }),
        );
      const commissionCents = commissionOf(valueCents, c.amount_cents);
      r.appts += appts;
      r.valueCents += valueCents;
      r.commissionCents += commissionCents;
      if (r.bp !== c.amount_cents) r.bp = null;
      r.months.push({
        month,
        appts,
        valueCents,
        bp: c.amount_cents,
        commissionCents,
      });
    }
  // Quem não teve consultas no período não aparece (ex.: só deu aulas, ou já saiu).
  return [...rows.values()]
    .filter((r) => r.appts > 0)
    .sort(
      (a, b) =>
        b.commissionCents - a.commissionCents || a.name.localeCompare(b.name),
    );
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

/** CSV (Excel em português): especialidades, profissionais e comissões (mês a mês). */
export function marginsCsv(
  m: Margins,
  label: string,
  commissions: CommissionRow[] = [],
): string {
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
  if (commissions.length)
    lines.push(
      "",
      "Comissões (consultas realizadas, mesmo por pagar)",
      "Profissional;Mês;Consultas;Valor das consultas;Percentagem;Comissão",
      ...commissions.flatMap((r) =>
        r.months.map(
          (x) =>
            `${q(r.name)};${x.month.slice(0, 7)};${x.appts};${eur(x.valueCents)};${(x.bp / 100).toFixed(2).replace(".", ",")};${eur(x.commissionCents)}`,
        ),
      ),
      `Total;;${commissions.reduce((a, r) => a + r.appts, 0)};${eur(commissions.reduce((a, r) => a + r.valueCents, 0))};;${eur(commissions.reduce((a, r) => a + r.commissionCents, 0))}`,
    );
  return lines.join("\r\n");
}

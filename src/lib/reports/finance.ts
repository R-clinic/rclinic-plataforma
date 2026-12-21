/**
 * Relatório financeiro (EBITDA, margem, indicadores) a partir de `report_finance`.
 *
 * Valores de gestão: receita = pagamentos recebidos no mês; despesas = o que se registou
 * (à mão, fixas ou importadas do contabilista), com IVA. As contas oficiais e os
 * impostos são os do contabilista.
 */
import { addDays, addMonths, formatMonth, isDateKey } from "@/lib/time/lisbon";

export type ExpenseCategory =
  | "staff"
  | "contractors"
  | "rent"
  | "utilities"
  | "supplies"
  | "accounting"
  | "maintenance"
  | "software"
  | "marketing"
  | "insurance"
  | "bank_fees"
  | "other"
  | "depreciation"
  | "interest"
  | "income_tax";

type CategoryInfo = {
  id: ExpenseCategory;
  label: string;
  /** Abaixo do EBITDA (amortizações, juros, imposto sobre o rendimento). */
  below?: boolean;
  /** Varia com o trabalho feito (conta para o ponto de equilíbrio). */
  variable?: boolean;
};

/** Pela ordem das contas do mês. */
export const EXPENSE_CATEGORIES: CategoryInfo[] = [
  { id: "staff", label: "Pessoal (custo total: salários e encargos)" },
  { id: "contractors", label: "Prestadores (recibos verdes)", variable: true },
  { id: "rent", label: "Renda" },
  { id: "utilities", label: "Água, luz, gás e internet" },
  { id: "supplies", label: "Material clínico e consumíveis", variable: true },
  { id: "accounting", label: "Contabilidade e serviços" },
  { id: "maintenance", label: "Manutenção e limpeza" },
  { id: "software", label: "Software e subscrições" },
  { id: "marketing", label: "Marketing" },
  { id: "insurance", label: "Seguros" },
  {
    id: "bank_fees",
    label: "Comissões bancárias e do terminal",
    variable: true,
  },
  { id: "other", label: "Outras despesas" },
  { id: "depreciation", label: "Amortizações (equipamento)", below: true },
  { id: "interest", label: "Juros e encargos do banco", below: true },
  { id: "income_tax", label: "Imposto sobre o rendimento", below: true },
];

const BY_ID = new Map(EXPENSE_CATEGORIES.map((c) => [c.id, c]));

export function isExpenseCategory(v: unknown): v is ExpenseCategory {
  return typeof v === "string" && BY_ID.has(v as ExpenseCategory);
}

export function categoryLabel(id: string): string {
  return BY_ID.get(id as ExpenseCategory)?.label ?? id;
}

// ---------------------------------------------------------------------------
// Período
// ---------------------------------------------------------------------------

export type FinancePeriod = "mes" | "trimestre" | "ano" | "12meses";
export const FINANCE_PERIODS: { id: FinancePeriod; label: string }[] = [
  { id: "mes", label: "Mês" },
  { id: "trimestre", label: "Trimestre" },
  { id: "ano", label: "Ano" },
  { id: "12meses", label: "Últimos 12 meses" },
];

export type FinanceRange = {
  period: FinancePeriod;
  /** Primeiro dia do primeiro mês. */
  from: string;
  /** Último dia do último mês. */
  to: string;
  /** Meses do período (primeiro dia de cada um). */
  months: string[];
  label: string;
  /** Mesmo tamanho, logo antes (para comparar). */
  prevMonths: string[];
  /** Data de referência do período anterior/seguinte. */
  prev: string;
  next: string;
  /** 12 meses do gráfico, a acabar no último mês do período. */
  chartMonths: string[];
};

const lastDay = (month: string) => addDays(addMonths(month, 1), -1);

function monthsFrom(first: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => addMonths(first, i));
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Período a partir do endereço (`periodo`, `data`); por omissão, o mês de hoje. */
export function financeRange(
  params: { periodo?: string; data?: string },
  today: string,
): FinanceRange {
  const period: FinancePeriod = FINANCE_PERIODS.some(
    (p) => p.id === params.periodo,
  )
    ? (params.periodo as FinancePeriod)
    : "mes";
  const ref = `${(params.data && isDateKey(params.data) ? params.data : today).slice(0, 7)}-01`;
  let first: string;
  let n: number;
  let label: string;
  switch (period) {
    case "trimestre": {
      const q = Math.floor((Number(ref.slice(5, 7)) - 1) / 3);
      first = `${ref.slice(0, 4)}-${String(q * 3 + 1).padStart(2, "0")}-01`;
      n = 3;
      label = `${q + 1}.º trimestre de ${ref.slice(0, 4)}`;
      break;
    }
    case "ano":
      first = `${ref.slice(0, 4)}-01-01`;
      n = 12;
      label = `Ano de ${ref.slice(0, 4)}`;
      break;
    case "12meses":
      first = addMonths(ref, -11);
      n = 12;
      label = `12 meses até ${formatMonth(ref)}`;
      break;
    default:
      first = ref;
      n = 1;
      label = cap(formatMonth(ref));
  }
  const months = monthsFrom(first, n);
  const lastMonth = months[n - 1];
  const step = period === "12meses" ? 1 : n;
  return {
    period,
    from: first,
    to: lastDay(lastMonth),
    months,
    label,
    prevMonths: monthsFrom(addMonths(first, -n), n),
    prev: addMonths(period === "12meses" ? lastMonth : first, -step),
    next: addMonths(period === "12meses" ? lastMonth : first, step),
    chartMonths: monthsFrom(addMonths(lastMonth, -11), 12),
  };
}

/** Datas a pedir à BD para ter o período, o anterior e o gráfico. */
export function fetchSpan(r: FinanceRange): { from: string; to: string } {
  const firsts = [r.prevMonths[0], r.chartMonths[0], r.months[0]].sort();
  return { from: firsts[0], to: r.to };
}

// ---------------------------------------------------------------------------
// Contas
// ---------------------------------------------------------------------------

export type FinanceData = {
  revenue: { month: string; amount_cents: number }[];
  expenses: { month: string; category: string; amount_cents: number }[];
  activity: {
    month: string;
    n: number;
    minutes: number;
    value_cents: number;
  }[];
  packs_unused_cents: number;
};

export type Accounts = {
  revenue: number;
  /** Por categoria (só as que têm valor), pela ordem de EXPENSE_CATEGORIES. */
  operating: { id: ExpenseCategory; label: string; cents: number }[];
  operatingTotal: number;
  ebitda: number;
  /** EBITDA ÷ receita (null sem receita). */
  margin: number | null;
  depreciation: number;
  interest: number;
  incomeTax: number;
  /** Resultado antes de impostos = EBITDA − amortizações − juros. */
  preTax: number;
  /** Depois do imposto sobre o rendimento (só se foi registado). */
  net: number | null;
  variable: number;
  staffCost: number;
  /** Algum valor de despesa registado no período. */
  hasExpenses: boolean;
  appointments: number;
  minutes: number;
  valueCents: number;
};

/** Contas de um conjunto de meses. */
export function accountsFor(data: FinanceData, months: string[]): Accounts {
  const set = new Set(months);
  const revenue = sum(
    data.revenue.filter((r) => set.has(r.month)).map((r) => r.amount_cents),
  );
  const byCat = new Map<string, number>();
  for (const e of data.expenses)
    if (set.has(e.month))
      byCat.set(e.category, (byCat.get(e.category) ?? 0) + e.amount_cents);
  const operating = EXPENSE_CATEGORIES.filter(
    (c) => !c.below && (byCat.get(c.id) ?? 0) > 0,
  ).map((c) => ({ id: c.id, label: c.label, cents: byCat.get(c.id) ?? 0 }));
  const operatingTotal = sum(operating.map((o) => o.cents));
  const ebitda = revenue - operatingTotal;
  const get = (id: ExpenseCategory) => byCat.get(id) ?? 0;
  const preTax = ebitda - get("depreciation") - get("interest");
  const act = data.activity.filter((a) => set.has(a.month));
  return {
    revenue,
    operating,
    operatingTotal,
    ebitda,
    margin: revenue > 0 ? ebitda / revenue : null,
    depreciation: get("depreciation"),
    interest: get("interest"),
    incomeTax: get("income_tax"),
    preTax,
    net: get("income_tax") > 0 ? preTax - get("income_tax") : null,
    variable: sum(
      EXPENSE_CATEGORIES.filter((c) => c.variable).map((c) => get(c.id)),
    ),
    staffCost: get("staff") + get("contractors"),
    hasExpenses: [...byCat.values()].some((v) => v > 0),
    appointments: sum(act.map((a) => a.n)),
    minutes: sum(act.map((a) => a.minutes)),
    valueCents: sum(act.map((a) => a.value_cents)),
  };
}

function sum(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0);
}

export type Indicators = {
  /** Valor médio (preçário) de cada consulta realizada. */
  avgPerAppointment: number | null;
  /** Valor (preçário) por hora de consulta realizada. */
  perHour: number | null;
  /** Receita por mês para não perder dinheiro (custos fixos ÷ (1 − variáveis/receita)). */
  breakEvenMonthly: number | null;
  /** Receita média por mês menos o ponto de equilíbrio. */
  aboveBreakEven: number | null;
  /** (Pessoal + prestadores) ÷ receita. */
  staffShare: number | null;
};

export function indicators(a: Accounts, nMonths: number): Indicators {
  const fixed = a.operatingTotal - a.variable;
  const ratio = a.revenue > 0 ? a.variable / a.revenue : null;
  const breakEven =
    ratio !== null && ratio < 1 && a.hasExpenses
      ? Math.round(fixed / (1 - ratio) / nMonths)
      : null;
  return {
    avgPerAppointment:
      a.appointments > 0 ? Math.round(a.valueCents / a.appointments) : null,
    perHour: a.minutes > 0 ? Math.round((a.valueCents * 60) / a.minutes) : null,
    breakEvenMonthly: breakEven,
    aboveBreakEven:
      breakEven === null ? null : Math.round(a.revenue / nMonths) - breakEven,
    staffShare: a.revenue > 0 && a.hasExpenses ? a.staffCost / a.revenue : null,
  };
}

/** Uma barra do gráfico por mês. */
export function monthlySeries(data: FinanceData, months: string[]) {
  return months.map((m) => {
    const a = accountsFor(data, [m]);
    return {
      month: m,
      revenue: a.revenue,
      ebitda: a.ebitda,
      has: a.hasExpenses,
    };
  });
}

/** Margem EBITDA dos meses com receita e despesas registadas (null se nenhum). */
export function averageMargin(
  data: FinanceData,
  months: string[],
): number | null {
  const ok = months.filter((m) => {
    const a = accountsFor(data, [m]);
    return a.revenue > 0 && a.hasExpenses;
  });
  const a = accountsFor(data, ok);
  return ok.length && a.revenue > 0 ? a.ebitda / a.revenue : null;
}

/** Variação relativa (null quando não há base). */
export function change(now: number, before: number): number | null {
  return before > 0 ? (now - before) / before : null;
}

// ---------------------------------------------------------------------------
// Excel
// ---------------------------------------------------------------------------

function csvCell(v: string | number) {
  const s = String(v);
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const euros = (c: number) => (c / 100).toFixed(2).replace(".", ",");

/** Contas mês a mês do período, com total (separador ";", vírgula decimal). */
export function financeCsv(data: FinanceData, r: FinanceRange): string {
  const cols = r.months.map((m) => accountsFor(data, [m]));
  const total = accountsFor(data, r.months);
  const all = [...cols, total];
  const cat = (id: ExpenseCategory) => (a: Accounts) =>
    a.operating.find((o) => o.id === id)?.cents ?? 0;
  const row = (label: string, f: (a: Accounts) => number) => [
    label,
    ...all.map((a) => euros(f(a))),
  ];
  const lines: (string | number)[][] = [
    [`Financeiro Rclinic — ${r.label} (valores de gestão, com IVA)`],
    [],
    ["", ...r.months.map((m) => formatMonth(m)), "Total"],
    row("Receita (recebida)", (a) => a.revenue),
    ...EXPENSE_CATEGORIES.filter((c) => !c.below).map((c) =>
      row(c.label, cat(c.id)),
    ),
    row("Despesas do dia a dia", (a) => a.operatingTotal),
    row("EBITDA", (a) => a.ebitda),
    [
      "Margem EBITDA",
      ...all.map((a) =>
        a.margin === null
          ? ""
          : `${(a.margin * 100).toFixed(1).replace(".", ",")} %`,
      ),
    ],
    row("Amortizações (equipamento)", (a) => a.depreciation),
    row("Juros e encargos do banco", (a) => a.interest),
    row("Resultado antes de impostos", (a) => a.preTax),
    row("Imposto sobre o rendimento", (a) => a.incomeTax),
  ];
  return lines.map((l) => l.map(csvCell).join(";")).join("\r\n");
}

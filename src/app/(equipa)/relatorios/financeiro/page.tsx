import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { formatEuros } from "@/lib/money";
import { dateKeyOf } from "@/lib/time/lisbon";
import {
  accountsFor,
  averageMargin,
  change,
  fetchSpan,
  FINANCE_PERIODS,
  financeRange,
  indicators,
  monthlySeries,
  type FinanceRange,
} from "@/lib/reports/finance";
import { loadFinance } from "@/lib/reports/finance-data";
import { ReportsTabs } from "@/components/reports/ReportsTabs";
import { FinanceChart } from "@/components/reports/FinanceChart";

export const metadata: Metadata = { title: "Financeiro" };
export const instant = false;

const card = "rounded-[22px] bg-white p-5 shadow-card";
const pct = (x: number | null) =>
  x === null
    ? "—"
    : `${(x * 100).toLocaleString("pt-PT", { maximumFractionDigits: 1 })} %`;
const minus = (c: number) => (c ? `− ${formatEuros(c)}` : formatEuros(0));

function href(r: FinanceRange, data: string, periodo = r.period) {
  return `/relatorios/financeiro?periodo=${periodo}&data=${data}`;
}

function Delta({
  now,
  before,
  money,
}: {
  now: number;
  before: number;
  money?: boolean;
}) {
  const c = change(now, before);
  if (money) {
    const d = now - before;
    if (!before && !now) return null;
    return (
      <p className={`text-sm ${d >= 0 ? "text-[#1f6b45]" : "text-[#8a1c1c]"}`}>
        {d >= 0 ? "▲" : "▼"} {formatEuros(Math.abs(d))} face ao período anterior
      </p>
    );
  }
  if (c === null) return null;
  return (
    <p className="text-sm text-[#5b6b7a]">
      {c >= 0 ? "▲" : "▼"} {pct(Math.abs(c))} face ao período anterior
    </p>
  );
}

function Kpi({
  label,
  value,
  children,
  strong,
  testId,
}: {
  label: string;
  value: string;
  children?: ReactNode;
  strong?: boolean;
  testId?: string;
}) {
  return (
    <div
      className={`${card} flex flex-col gap-1 ${strong ? "shadow-[var(--shadow-card),inset_0_0_0_2px_#c89d56]" : ""}`}
    >
      <p className="text-sm font-semibold text-[#5b6b7a]">{label}</p>
      <p
        className="text-2xl font-bold text-[#083050] sm:text-3xl"
        data-testid={testId}
      >
        {value}
      </p>
      {children}
    </div>
  );
}

export default async function FinancePage({
  searchParams,
}: PageProps<"/relatorios/financeiro">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("finance.manage"))
    return (
      <main className="flex-1 px-4 py-8 sm:px-6">
        <p>O relatório financeiro é só para o administrador.</p>
      </main>
    );
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? sp[k] : undefined);
  const today = dateKeyOf(new Date());
  const range = financeRange(
    { periodo: one("periodo"), data: one("data") },
    today,
  );
  const span = fetchSpan(range);
  const data = await loadFinance(span.from, span.to);
  const a = accountsFor(data, range.months);
  const before = accountsFor(data, range.prevMonths);
  const ind = indicators(a, range.months.length);
  const avg = averageMargin(data, range.chartMonths);
  const series = monthlySeries(data, range.chartMonths);
  const perMonth = range.months.length > 1 ? " por mês" : "";

  const rows: { label: string; cents: number; kind?: "total" | "ebitda" }[] = [
    { label: "Receita (recebida)", cents: a.revenue, kind: "total" },
    ...a.operating.map((o) => ({ label: o.label, cents: -o.cents })),
    { label: "EBITDA", cents: a.ebitda, kind: "ebitda" },
    ...(a.depreciation
      ? [{ label: "Amortizações (equipamento)", cents: -a.depreciation }]
      : []),
    ...(a.interest
      ? [{ label: "Juros e encargos do banco", cents: -a.interest }]
      : []),
    { label: "Resultado antes de impostos", cents: a.preTax, kind: "total" },
    ...(a.net !== null
      ? [
          { label: "Imposto sobre o rendimento", cents: -a.incomeTax },
          {
            label: "Resultado depois de impostos",
            cents: a.net,
            kind: "total" as const,
          },
        ]
      : []),
  ];

  const tiles: { value: string; label: string; testId: string }[] = [
    {
      value:
        ind.avgPerAppointment === null
          ? "—"
          : formatEuros(ind.avgPerAppointment),
      label: "Valor médio por consulta (preçário)",
      testId: "ind-avg",
    },
    {
      value: ind.perHour === null ? "—" : formatEuros(ind.perHour),
      label: "Valor por hora de consulta",
      testId: "ind-hour",
    },
    {
      value:
        ind.breakEvenMonthly === null ? "—" : formatEuros(ind.breakEvenMonthly),
      label:
        ind.aboveBreakEven === null
          ? "Ponto de equilíbrio (receita por mês para não perder dinheiro)"
          : `Ponto de equilíbrio por mês: está ${formatEuros(Math.abs(ind.aboveBreakEven))} ${ind.aboveBreakEven >= 0 ? "acima" : "abaixo"}`,
      testId: "ind-breakeven",
    },
    {
      value: pct(ind.staffShare),
      label: "Peso do pessoal e prestadores na receita",
      testId: "ind-staff",
    },
    {
      value: formatEuros(Number(data.packs_unused_cents)),
      label: "Packs já pagos por gastar (hoje)",
      testId: "ind-packs",
    },
  ];

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Relatórios</h1>
        <a
          href={`/relatorios/financeiro/csv?periodo=${range.period}&data=${range.months[0]}`}
          className="flex h-10 items-center rounded-[10px] bg-[#f1f4f8] px-4 text-sm font-semibold text-[#083050]"
        >
          Descarregar (Excel)
        </a>
      </div>
      <ReportsTabs current="financeiro" perms={perms} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav
          aria-label="Período"
          className="flex w-fit flex-wrap rounded-[18px] bg-[#f1efe9] p-0.5"
        >
          {FINANCE_PERIODS.map((p) => (
            <Link
              key={p.id}
              href={href(range, range.months[range.months.length - 1], p.id)}
              aria-current={range.period === p.id ? "page" : undefined}
              className={`flex h-8 items-center rounded-full px-3 text-[13px] ${
                range.period === p.id
                  ? "glass-pill font-bold text-[#083050]"
                  : "font-semibold text-[#4a5b6b]"
              }`}
            >
              {p.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Link
            href={href(range, range.prev)}
            aria-label="Período anterior"
            className="flex size-9 items-center justify-center rounded-[10px] bg-white text-[#33475a] ring-1 ring-[#ece9e2] hover:bg-[#f6f5f1]"
          >
            ‹
          </Link>
          <h2 className="text-lg font-semibold" data-testid="finance-label">
            {range.label}
          </h2>
          <Link
            href={href(range, range.next)}
            aria-label="Período seguinte"
            className="flex size-9 items-center justify-center rounded-[10px] bg-white text-[#33475a] ring-1 ring-[#ece9e2] hover:bg-[#f6f5f1]"
          >
            ›
          </Link>
        </div>
      </div>

      {!a.hasExpenses ? (
        <p
          role="status"
          className="rounded-xl bg-[#fbf6ec] p-3 text-sm text-[#5b4a2a]"
        >
          Ainda não há despesas registadas neste período, por isso o EBITDA é
          igual à receita.{" "}
          <Link href="/relatorios/despesas" className="font-semibold underline">
            Registar despesas
          </Link>
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi
          label="Receita"
          value={formatEuros(a.revenue)}
          testId="kpi-revenue"
        >
          <Delta now={a.revenue} before={before.revenue} />
        </Kpi>
        <Kpi
          label="Despesas do dia a dia"
          value={formatEuros(a.operatingTotal)}
          testId="kpi-expenses"
        >
          <Delta now={a.operatingTotal} before={before.operatingTotal} />
        </Kpi>
        <Kpi
          label="EBITDA"
          value={formatEuros(a.ebitda)}
          strong
          testId="kpi-ebitda"
        >
          {before.hasExpenses ? (
            <Delta now={a.ebitda} before={before.ebitda} money />
          ) : null}
        </Kpi>
        <Kpi label="Margem EBITDA" value={pct(a.margin)} testId="kpi-margin">
          {avg !== null ? (
            <p className="text-sm text-[#5b6b7a]">
              média dos últimos 12 meses: {pct(avg)}
            </p>
          ) : null}
        </Kpi>
      </div>

      <section aria-labelledby="fin-chart" className={card}>
        <h3 id="fin-chart" className="mb-3 text-lg font-semibold">
          Receita e EBITDA, últimos 12 meses
        </h3>
        <FinanceChart points={series} />
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start">
        <section aria-labelledby="fin-pl" className={card}>
          <h3 id="fin-pl" className="mb-2 text-lg font-semibold">
            Contas {range.months.length > 1 ? "do período" : "do mês"}{" "}
            (simplificadas)
          </h3>
          <table
            className="w-full text-sm sm:text-base"
            data-testid="finance-accounts"
          >
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.label}
                  className={
                    r.kind === "ebitda"
                      ? "bg-[#fbf6ec] font-bold text-[#083050]"
                      : r.kind === "total"
                        ? "border-t-2 border-[#d9d2c4] font-bold text-[#083050]"
                        : "border-t border-[#f1eee8]"
                  }
                >
                  <td className="py-2 pl-2">{r.label}</td>
                  <td className="py-2 pr-2 text-right whitespace-nowrap tabular-nums">
                    {r.cents < 0 ? minus(-r.cents) : formatEuros(r.cents)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-sm text-[#5b6b7a]">
            Valores de gestão, para decidir: receita é o que se recebeu e as
            despesas levam IVA. As contas oficiais e os impostos são os do
            contabilista.
          </p>
        </section>

        <section aria-labelledby="fin-ind" className={card}>
          <h3 id="fin-ind" className="mb-3 text-lg font-semibold">
            Indicadores{perMonth ? ` (ponto de equilíbrio${perMonth})` : ""}
          </h3>
          <ul className="grid gap-3 sm:grid-cols-2">
            {tiles.map((t) => (
              <li
                key={t.testId}
                className="rounded-[14px] bg-[#f6f5f1] px-4 py-3"
              >
                <b
                  className="block text-xl text-[#083050]"
                  data-testid={t.testId}
                >
                  {t.value}
                </b>
                <span className="text-sm text-[#5b6b7a]">{t.label}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-[#5b6b7a]">
            Consultas realizadas no período: {a.appointments}. O ponto de
            equilíbrio considera variáveis os prestadores, o material e as
            comissões bancárias.
          </p>
        </section>
      </div>
    </main>
  );
}

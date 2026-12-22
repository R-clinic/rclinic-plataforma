import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { formatEuros } from "@/lib/money";
import { dateKeyOf, formatMonth } from "@/lib/time/lisbon";
import {
  FINANCE_PERIODS,
  financeRange,
  type FinanceRange,
} from "@/lib/reports/finance";
import {
  computeCommissions,
  computeMargins,
  costText,
  currentCost,
  percentText,
  type MarginRow,
} from "@/lib/reports/margins";
import { loadMargins, loadStaffCosts } from "@/lib/reports/margins-data";
import { ReportsTabs } from "@/components/reports/ReportsTabs";
import { StaffCostEditor } from "@/components/reports/StaffCostEditor";

export const metadata: Metadata = { title: "Margens" };
export const instant = false;

const card = "rounded-[22px] bg-white p-5 shadow-card";
const pct = (x: number | null) =>
  x === null
    ? "—"
    : `${(x * 100).toLocaleString("pt-PT", { maximumFractionDigits: 0 })} %`;
const hours = (min: number) =>
  `${(min / 60).toLocaleString("pt-PT", { maximumFractionDigits: 1 })} h`;
const money = (c: number) => (c < 0 ? `−${formatEuros(-c)}` : formatEuros(c));
const tone = (c: number) => (c < 0 ? "text-[#8a1c1c]" : "text-[#1f6b45]");

function href(r: FinanceRange, data: string, periodo = r.period) {
  return `/relatorios/margens?periodo=${periodo}&data=${data}`;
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
  testId: string;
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

function Bar({ value }: { value: number | null }) {
  const w = value === null ? 0 : Math.max(0, Math.min(1, value)) * 100;
  return (
    <span
      aria-hidden
      className="ml-2 inline-block h-2 w-20 overflow-hidden rounded bg-[#e9edf2] align-middle max-sm:hidden"
    >
      <span className="block h-full bg-[#083050]" style={{ width: `${w}%` }} />
    </span>
  );
}

const th = "px-2 py-2 text-right font-semibold text-[#5b6b7a]";
const td = "px-2 py-2.5 text-right whitespace-nowrap tabular-nums";

export default async function MarginsPage({
  searchParams,
}: PageProps<"/relatorios/margens">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("finance.manage"))
    return (
      <main className="flex-1 px-4 py-8 sm:px-6">
        <p>As margens são só para o administrador.</p>
      </main>
    );
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? sp[k] : undefined);
  const today = dateKeyOf(new Date());
  const thisMonth = `${today.slice(0, 7)}-01`;
  const range = financeRange(
    { periodo: one("periodo"), data: one("data") },
    today,
  );
  const [data, team] = await Promise.all([
    loadMargins(range.from, range.to),
    loadStaffCosts(),
  ]);
  const m = computeMargins(data, range.months);
  const commissions = computeCommissions(data, range.months);
  const commissionTotal = commissions.reduce(
    (a, r) => a + r.commissionCents,
    0,
  );
  const missing = m.staff.filter((s) => s.noCost);
  const total: MarginRow = m.total;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Relatórios</h1>
        <a
          href={`/relatorios/margens/csv?periodo=${range.period}&data=${range.months[0]}`}
          className="flex h-10 items-center rounded-[10px] bg-[#f1f4f8] px-4 text-sm font-semibold text-[#083050]"
        >
          Descarregar (Excel)
        </a>
      </div>
      <ReportsTabs current="margens" perms={perms} />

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
          <h2 className="text-lg font-semibold" data-testid="margins-label">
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

      {missing.length ? (
        <p
          role="status"
          className="rounded-xl bg-[#fbf6ec] p-3 text-sm text-[#5b4a2a]"
          data-testid="margins-missing"
        >
          Sem custo registado: {missing.map((s) => s.name).join(", ")}. A margem
          dessas pessoas aparece sem custo.{" "}
          <a href="#custos" className="font-semibold underline">
            Definir custos
          </a>
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi
          label="Receita da equipa"
          value={formatEuros(total.revenue)}
          testId="kpi-m-revenue"
        />
        <Kpi
          label="Custo da equipa"
          value={formatEuros(total.cost)}
          testId="kpi-m-cost"
        />
        <Kpi
          label="Margem da equipa"
          value={money(total.margin)}
          strong
          testId="kpi-m-margin"
        >
          <p className="text-sm text-[#5b6b7a]">{pct(total.pct)} da receita</p>
        </Kpi>
        <Kpi
          label="Depois das outras despesas"
          value={money(m.result)}
          testId="kpi-m-result"
        >
          <p className="text-sm text-[#5b6b7a]">
            renda, luz, receção… {formatEuros(m.otherExpenses)}
          </p>
        </Kpi>
      </div>

      <section aria-labelledby="mg-disc" className={card}>
        <h3 id="mg-disc" className="mb-2 text-lg font-semibold">
          Por especialidade
        </h3>
        <div className="overflow-x-auto">
          <table
            className="w-full text-sm sm:text-base"
            data-testid="margins-disciplines"
          >
            <thead>
              <tr className="border-b border-[#ebe7de]">
                <th className={`${th} text-left`}>Especialidade</th>
                <th className={th}>Receita</th>
                <th className={th}>Custo da equipa</th>
                <th className={th}>Margem</th>
                <th className={th}>%</th>
              </tr>
            </thead>
            <tbody>
              {m.disciplines.length ? (
                m.disciplines.map((r) => (
                  <tr key={r.key} className="border-b border-[#f1eee8]">
                    <td className="px-2 py-2.5">{r.name}</td>
                    <td className={td}>{formatEuros(r.revenue)}</td>
                    <td className={td}>{formatEuros(r.cost)}</td>
                    <td className={`${td} font-bold ${tone(r.margin)}`}>
                      {money(r.margin)}
                    </td>
                    <td className={td}>
                      {pct(r.pct)}
                      <Bar value={r.pct} />
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="px-2 py-4 text-[#5b6b7a]">
                    Sem consultas realizadas nem aulas neste período.
                  </td>
                </tr>
              )}
              <tr className="border-t-2 border-[#d9d2c4] font-bold text-[#083050]">
                <td className="px-2 py-2.5">Total</td>
                <td className={td}>{formatEuros(total.revenue)}</td>
                <td className={td}>{formatEuros(total.cost)}</td>
                <td className={td}>{money(total.margin)}</td>
                <td className={td}>{pct(total.pct)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-sm text-[#5b6b7a]">
          Receita das consultas = valor do preçário das realizadas; Pilates = o
          que se recebeu, repartido pelos instrutores conforme as aulas dadas.
          Quem trabalha em várias especialidades tem o custo repartido pelas
          horas. Valores de gestão, não são as contas oficiais.
          {m.pilatesUnassigned
            ? ` Pilates recebido sem aulas dadas no mês (fica de fora): ${formatEuros(m.pilatesUnassigned)}.`
            : ""}
        </p>
      </section>

      <section aria-labelledby="mg-staff" className={card}>
        <h3 id="mg-staff" className="mb-2 text-lg font-semibold">
          Por profissional
        </h3>
        <div className="overflow-x-auto">
          <table
            className="w-full min-w-[560px] text-sm sm:text-base"
            data-testid="margins-staff"
          >
            <thead>
              <tr className="border-b border-[#ebe7de]">
                <th className={`${th} text-left`}>Profissional</th>
                <th className={th}>Horas</th>
                <th className={th}>Receita</th>
                <th className={th}>Custo</th>
                <th className={th}>Margem</th>
                <th className={th}>Por hora</th>
              </tr>
            </thead>
            <tbody>
              {m.staff.map((s) => (
                <tr key={s.key} className="border-b border-[#f1eee8]">
                  <td className="px-2 py-2.5">
                    <span className="font-semibold">{s.name}</span>
                    <span className="block text-xs text-[#5b6b7a]">
                      {s.disciplines.join(", ") || "Sem atividade"}
                      {s.noCost ? " · sem custo registado" : ""}
                    </span>
                  </td>
                  <td className={td}>{hours(s.minutes)}</td>
                  <td className={td}>{formatEuros(s.revenue)}</td>
                  <td className={td}>{formatEuros(s.cost)}</td>
                  <td className={`${td} font-bold ${tone(s.margin)}`}>
                    {money(s.margin)}
                  </td>
                  <td className={td}>
                    {s.perHour === null ? "—" : formatEuros(s.perHour)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section
        aria-labelledby="mg-comm"
        className={card}
        data-testid="commissions"
      >
        <h3 id="mg-comm" className="text-lg font-semibold">
          Comissões
        </h3>
        <p className="mb-2 text-sm text-[#5b6b7a]">
          Percentagem do valor de todas as consultas realizadas («Chegou» ou
          «Concluída»), mesmo as que ainda estão por pagar. As aulas de Pilates
          não contam.
        </p>
        {commissions.length ? (
          <div className="overflow-x-auto">
            <table
              className="w-full text-sm sm:text-base"
              data-testid="commissions-table"
            >
              <thead>
                <tr className="border-b border-[#ebe7de]">
                  <th className={`${th} text-left`}>Profissional</th>
                  <th className={`${th} max-sm:hidden`}>Consultas</th>
                  <th className={th}>Valor</th>
                  <th className={`${th} max-sm:hidden`}>%</th>
                  <th className={th}>Comissão</th>
                </tr>
              </thead>
              <tbody>
                {commissions.flatMap((r) => [
                  <tr key={r.staffId} className="border-b border-[#f1eee8]">
                    <td className="px-2 py-2.5">
                      <span className="font-semibold">{r.name}</span>
                      <span className="block text-xs text-[#5b6b7a] sm:hidden">
                        {r.appts} consultas ·{" "}
                        {r.bp === null ? "variou" : percentText(r.bp)}
                      </span>
                    </td>
                    <td className={`${td} max-sm:hidden`}>{r.appts}</td>
                    <td className={td}>{formatEuros(r.valueCents)}</td>
                    <td className={`${td} max-sm:hidden`}>
                      {r.bp === null ? "variou" : percentText(r.bp)}
                    </td>
                    <td className={`${td} font-bold text-[#083050]`}>
                      {formatEuros(r.commissionCents)}
                    </td>
                  </tr>,
                  ...(r.months.length > 1
                    ? r.months.map((x) => (
                        <tr
                          key={`${r.staffId}-${x.month}`}
                          className="border-b border-[#f1eee8] text-sm text-[#5b6b7a]"
                        >
                          <td className="px-2 py-1.5 pl-6 first-letter:uppercase">
                            {formatMonth(x.month)}
                          </td>
                          <td className={`${td} py-1.5 max-sm:hidden`}>
                            {x.appts}
                          </td>
                          <td className={`${td} py-1.5`}>
                            {formatEuros(x.valueCents)}
                          </td>
                          <td className={`${td} py-1.5 max-sm:hidden`}>
                            {percentText(x.bp)}
                          </td>
                          <td className={`${td} py-1.5`}>
                            {formatEuros(x.commissionCents)}
                          </td>
                        </tr>
                      ))
                    : []),
                ])}
                <tr className="border-t-2 border-[#d9d2c4] font-bold text-[#083050]">
                  <td className="px-2 py-2.5">Total</td>
                  <td className={`${td} max-sm:hidden`}>
                    {commissions.reduce((a, r) => a + r.appts, 0)}
                  </td>
                  <td className={td}>
                    {formatEuros(
                      commissions.reduce((a, r) => a + r.valueCents, 0),
                    )}
                  </td>
                  <td className={`${td} max-sm:hidden`} />
                  <td className={td} data-testid="commissions-total">
                    {formatEuros(commissionTotal)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-[#5b6b7a]" data-testid="commissions-empty">
            Ninguém tem comissão neste período. Para definir, em «Custo de cada
            profissional» escolha «Comissão (% das consultas)».{" "}
            <a href="#custos" className="font-semibold underline">
              Definir comissões
            </a>
          </p>
        )}
      </section>

      <section
        id="custos"
        aria-labelledby="mg-costs"
        className={card}
        data-testid="staff-costs"
      >
        <h3 id="mg-costs" className="text-lg font-semibold">
          Custo de cada profissional
        </h3>
        <p className="mb-2 text-sm text-[#5b6b7a]">
          Por mês (custo total para a empresa: salário bruto, Segurança Social e
          seguro), por sessão (prestadores) ou comissão (percentagem das
          consultas realizadas). Mudar a partir de um mês guarda o valor antigo
          nos meses anteriores. Só o administrador vê. Quem não dá consultas nem
          aulas (ex.: receção) fica nas despesas comuns.
        </p>
        {m.staffExpenses ? (
          <p className="mb-2 text-sm text-[#5b6b7a]">
            Nas despesas deste período, pessoal e prestadores somam{" "}
            {formatEuros(m.staffExpenses)}; aqui, o custo da equipa soma{" "}
            {formatEuros(total.cost)}.
          </p>
        ) : null}
        <ul className="flex flex-col divide-y divide-[#f1eee8]">
          {team.map((s) => {
            const now = currentCost(s.costs, thisMonth);
            const last = s.costs[0];
            return (
              <li
                key={s.id}
                data-testid="staff-cost-row"
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="font-semibold">
                    {s.name}
                    {s.active ? "" : " (inativo)"}
                  </p>
                  <p className="text-sm text-[#5b6b7a]">
                    {now
                      ? `${costText(now.kind, now.amountCents)} · desde ${formatMonth(now.startsOn)}`
                      : last
                        ? `Sem custo este mês (último: ${costText(last.kind, last.amountCents)}, ${formatMonth(last.startsOn)}${last.endsOn ? ` a ${formatMonth(last.endsOn)}` : ""})`
                        : "Sem custo registado"}
                  </p>
                </div>
                <div className="sm:w-[22rem] sm:shrink-0">
                  <StaffCostEditor
                    staffId={s.id}
                    name={s.name}
                    month={thisMonth}
                    current={
                      last && last.endsOn === null
                        ? { kind: last.kind, amountCents: last.amountCents }
                        : null
                    }
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </main>
  );
}

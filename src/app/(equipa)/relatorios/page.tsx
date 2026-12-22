import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { formatEuros } from "@/lib/money";
import { dateKeyOf, formatShortWeekday } from "@/lib/time/lisbon";
import { loadReport } from "@/lib/reports/data";
import { ReportsTabs } from "@/components/reports/ReportsTabs";
import {
  PERIODS,
  changeText,
  previousRange,
  reportRange,
  type ReportRange,
} from "@/lib/reports/range";
import {
  noShowRate,
  PAYMENT_KIND_LABEL,
  PAYMENT_METHOD_LABEL,
  summarize,
  timeline,
  type Tally,
} from "@/lib/reports/summary";

export const metadata: Metadata = { title: "Relatórios" };
export const instant = false;

const pct = (x: number | null) =>
  x === null ? "—" : `${Math.round(x * 100)} %`;
const hours = (min: number) =>
  `${(min / 60).toLocaleString("pt-PT", { maximumFractionDigits: 1 })} h`;
const MONTHS = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

function query(r: ReportRange, over: Record<string, string> = {}) {
  const p = new URLSearchParams(
    r.period === "intervalo"
      ? { periodo: r.period, de: r.from, ate: r.to }
      : { periodo: r.period, data: r.from },
  );
  for (const [k, v] of Object.entries(over)) p.set(k, v);
  return `?${p.toString()}`;
}

export default async function ReportsPage({
  searchParams,
}: PageProps<"/relatorios">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("reports.view"))
    return (
      <main className="flex-1 px-4 py-8 sm:px-6">
        <p>Os relatórios são só para o administrador.</p>
      </main>
    );

  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? sp[k] : undefined);
  const today = dateKeyOf(new Date());
  const range = reportRange(
    {
      periodo: one("periodo"),
      data: one("data"),
      de: one("de"),
      ate: one("ate"),
    },
    today,
  );
  const prev = previousRange(range, today);
  const [data, prevData] = await Promise.all([
    loadReport(range.from, range.to),
    loadReport(prev.from, prev.to),
  ]);
  const s = summarize(data);
  const t = s.total;
  const ps = summarize(prevData);
  const pt = ps.total;
  const line = timeline(data.days, range.from, range.to);
  const maxN = Math.max(1, ...line.map((l) => l.n));

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Relatórios</h1>
        <a
          href={`/relatorios/csv${query(range)}`}
          className="flex h-10 items-center rounded-[10px] bg-[#f1f4f8] px-4 text-sm font-semibold text-[#083050]"
        >
          Descarregar (Excel)
        </a>
      </div>

      <ReportsTabs current="atividade" perms={perms} />

      <nav
        aria-label="Período"
        className="flex w-fit flex-wrap rounded-[18px] bg-[#f1efe9] p-0.5"
      >
        {PERIODS.map((p) => (
          <Link
            key={p.id}
            href={`/relatorios?periodo=${p.id}${p.id === "intervalo" ? "" : `&data=${range.from}`}`}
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

      <div className="flex flex-wrap items-center gap-3">
        {range.prev ? (
          <Link
            href={`/relatorios${query(range, { data: range.prev })}`}
            aria-label="Período anterior"
            className="flex size-9 items-center justify-center rounded-[10px] bg-white text-[#33475a] ring-1 ring-[#ece9e2] hover:bg-[#f6f5f1]"
          >
            ‹
          </Link>
        ) : null}
        <h2 className="text-lg font-semibold" data-testid="report-label">
          {range.label}
        </h2>
        {range.next ? (
          <Link
            href={`/relatorios${query(range, { data: range.next })}`}
            aria-label="Período seguinte"
            className="flex size-9 items-center justify-center rounded-[10px] bg-white text-[#33475a] ring-1 ring-[#ece9e2] hover:bg-[#f6f5f1]"
          >
            ›
          </Link>
        ) : null}
        {range.period === "intervalo" ? (
          <form className="flex flex-wrap items-end gap-2 text-sm">
            <input type="hidden" name="periodo" value="intervalo" />
            <label className="flex flex-col gap-1">
              De
              <input
                type="date"
                name="de"
                defaultValue={range.from}
                className="h-10 rounded-[10px] border-0 bg-[#f6f5f1] px-2 shadow-[inset_0_0_0_1px_#e6e2d9]"
              />
            </label>
            <label className="flex flex-col gap-1">
              Até
              <input
                type="date"
                name="ate"
                defaultValue={range.to}
                className="h-10 rounded-[10px] border-0 bg-[#f6f5f1] px-2 shadow-[inset_0_0_0_1px_#e6e2d9]"
              />
            </label>
            <button
              type="submit"
              className="h-10 rounded-xl bg-[#083050] px-4 font-semibold text-white"
            >
              Ver
            </button>
          </form>
        ) : null}
      </div>

      <section aria-label="Resumo" className="flex flex-col gap-2">
        <p className="text-sm text-[#5b6b7a]" data-testid="report-compare">
          Em comparação com {prev.label}
          {prev.partial
            ? " (os mesmos dias, porque este período ainda decorre)"
            : ""}
          .
        </p>
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Card
            label="Consultas realizadas"
            value={t.done}
            change={changeText(t.done, pt.done)}
            note={hours(t.minutes)}
          />
          <Card
            label="Valor realizado"
            value={formatEuros(t.valueCents)}
            change={changeText(t.valueCents, pt.valueCents)}
            note="pelo preçário"
          />
          <Card
            label="Faltas"
            value={t.noShow}
            change={changeText(t.noShow, pt.noShow)}
            lowerIsBetter
            note={`${pct(noShowRate(t))} das consultas`}
          />
          <Card
            label="Cancelamentos"
            value={t.cancelledOnTime + t.cancelledLate}
            change={changeText(
              t.cancelledOnTime + t.cancelledLate,
              pt.cancelledOnTime + pt.cancelledLate,
            )}
            lowerIsBetter
            note={`${t.cancelledLate} em cima da hora`}
          />
          <Card
            label="Marcadas online"
            value={t.online}
            note="pelo portal"
            change={changeText(t.online, pt.online)}
          />
          <Card label="Por realizar" value={t.open} note="marcadas" />
          <Card
            label="Clientes novos"
            value={s.newClients}
            note="fichas"
            change={changeText(s.newClients, ps.newClients)}
          />
          <Card
            label="Aulas de Pilates"
            value={s.pilates.sessions}
            change={changeText(s.pilates.sessions, ps.pilates.sessions)}
            note={`${s.pilates.attended} presenças`}
          />
          <Card
            label="Pagamentos registados"
            value={formatEuros(s.paymentsCents)}
            change={changeText(s.paymentsCents, ps.paymentsCents)}
            note="na receção"
          />
        </ul>
      </section>

      <Table
        title="Por especialidade"
        head={["Especialidade", ...TALLY_HEAD]}
        rows={s.disciplines.map((d) => [d.name, ...tallyCells(d.tally)])}
        total={["Total", ...tallyCells(t)]}
        empty="Sem marcações neste período."
      />

      <Table
        title="Por profissional"
        head={["Profissional", ...TALLY_HEAD, "Aulas Pilates", "Presenças"]}
        rows={s.staff.map((r) => [
          r.name,
          ...tallyCells(r.tally),
          r.pilates?.sessions ?? 0,
          r.pilates?.attended ?? 0,
        ])}
        total={[
          "Total",
          ...tallyCells(t),
          s.pilates.sessions,
          s.pilates.attended,
        ]}
        empty="Sem atividade neste período."
      />

      {line.length ? (
        <section
          aria-labelledby="timeline-title"
          className="flex flex-col gap-2"
        >
          <h2 id="timeline-title" className="text-lg font-semibold">
            Ao longo do período
          </h2>
          <ul className="shadow-card flex flex-col gap-1 rounded-2xl bg-white p-4 text-sm">
            {line.map((l) => (
              <li
                key={l.key}
                className="grid grid-cols-[7rem_1fr_6rem] items-center gap-3"
              >
                <span className="text-[#33475a]">
                  {l.key.length === 7
                    ? `${MONTHS[Number(l.key.slice(5, 7)) - 1]} ${l.key.slice(0, 4)}`
                    : `${formatShortWeekday(l.key)} ${l.key.slice(8, 10)}/${l.key.slice(5, 7)}`}
                </span>
                <span className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="h-3 rounded-sm bg-[#083050]"
                    style={{ width: `${Math.max(2, (l.n / maxN) * 100)}%` }}
                  />
                  <span className="tabular-nums">{l.n}</span>
                </span>
                <span className="text-right tabular-nums">
                  {formatEuros(l.valueCents)}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-muted text-xs">
            Barras: marcações (sem as canceladas). À direita: valor das
            realizadas.
          </p>
        </section>
      ) : null}

      <Table
        title="Pagamentos registados na receção"
        head={["O quê", "Forma", "N.º", "Valor"]}
        rows={s.payments.map((p) => [
          PAYMENT_KIND_LABEL[p.kind] ?? p.kind,
          PAYMENT_METHOD_LABEL[p.method] ?? p.method,
          p.n,
          formatEuros(p.amount_cents),
        ])}
        total={["Total", "", "", formatEuros(s.paymentsCents)]}
        empty="Sem pagamentos registados neste período."
      />

      <p className="text-muted text-sm">
        Os valores são os do preçário de cada marcação (preço menos desconto) e
        só contam as consultas realizadas. Os valores faturados chegam com a
        ligação ao Moloni. Os relatórios não mostram nomes de clientes nem dados
        clínicos.
      </p>
    </main>
  );
}

const TALLY_HEAD = [
  "Realizadas",
  "Horas",
  "Faltas",
  "Canceladas",
  "Por realizar",
  "Online",
  "Valor",
];
function tallyCells(t: Tally): (string | number)[] {
  return [
    t.done,
    hours(t.minutes),
    t.noShow,
    t.cancelledOnTime + t.cancelledLate,
    t.open,
    t.online,
    formatEuros(t.valueCents),
  ];
}

function Card({
  label,
  value,
  note,
  change,
  lowerIsBetter = false,
}: {
  label: string;
  value: ReactNode;
  note: string;
  /** Diferença para o período anterior ("+12 %"); null/undefined = não mostra. */
  change?: string | null;
  /** Faltas e cancelamentos: descer é bom. */
  lowerIsBetter?: boolean;
}) {
  const up = change?.startsWith("+");
  const down = change?.startsWith("−");
  const good = lowerIsBetter ? down : up;
  const bad = lowerIsBetter ? up : down;
  return (
    <li className="shadow-card flex flex-col gap-1 rounded-2xl bg-white p-4">
      <span className="text-muted text-sm">{label}</span>
      <span className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-2xl font-semibold text-[#083050] tabular-nums">
          {value}
        </span>
        {change ? (
          <span
            data-testid="report-change"
            className={`text-xs font-bold tabular-nums ${good ? "text-[#1f6b45]" : bad ? "text-[#a3352b]" : "text-[#5b6b7a]"}`}
          >
            {up ? "▲ " : down ? "▼ " : ""}
            {change}
          </span>
        ) : null}
      </span>
      <span className="text-muted text-xs">{note}</span>
    </li>
  );
}

function Table({
  title,
  head,
  rows,
  total,
  empty,
}: {
  title: string;
  head: string[];
  rows: (string | number)[][];
  total: (string | number)[];
  empty: string;
}) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      {rows.length ? (
        <div className="shadow-card overflow-x-auto rounded-2xl bg-white">
          <table aria-label={title} className="w-full min-w-[40rem] text-sm">
            <thead>
              <tr className="border-b border-[#ece9e2] text-[#33475a]">
                {head.map((h, i) => (
                  <th
                    key={h}
                    className={`px-3 py-2 font-semibold ${i ? "text-right" : "text-left"}`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ece9e2]">
              {rows.map((r, i) => (
                <tr key={i}>
                  {r.map((c, j) => (
                    <td
                      key={j}
                      className={`px-3 py-2 ${j ? "text-right tabular-nums" : ""}`}
                    >
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            {rows.length > 1 ? (
              <tfoot>
                <tr className="border-t-2 border-[#c3ccd5] font-semibold">
                  {total.map((c, j) => (
                    <td
                      key={j}
                      className={`px-3 py-2 ${j ? "text-right tabular-nums" : ""}`}
                    >
                      {c}
                    </td>
                  ))}
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>
      ) : (
        <p className="text-muted text-sm">{empty}</p>
      )}
    </section>
  );
}

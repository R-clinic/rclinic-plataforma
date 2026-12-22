import type { Metadata } from "next";
import Link from "next/link";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { formatEuros } from "@/lib/money";
import { addMonths, dateKeyOf, formatMonth } from "@/lib/time/lisbon";
import { formatDateKey, formatDateTime } from "@/lib/time/format";
import { categoryLabel } from "@/lib/reports/finance";
import { loadExpenses, type ExpenseItem } from "@/lib/reports/finance-data";
import { ReportsTabs } from "@/components/reports/ReportsTabs";
import { ExpenseForm } from "@/components/reports/ExpenseForm";
import { ExpenseImport } from "@/components/reports/ExpenseImport";
import {
  RecurringActions,
  VoidExpenseButton,
} from "@/components/reports/ExpenseActions";

export const metadata: Metadata = { title: "Despesas" };
export const instant = false;

const card = "rounded-[22px] bg-white p-5 shadow-card";
const SOURCE = {
  manual: "",
  recurring: "todos os meses",
  import: "do contabilista",
};

export default async function ExpensesPage({
  searchParams,
}: PageProps<"/relatorios/despesas">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("finance.manage"))
    return (
      <main className="flex-1 px-4 py-8 sm:px-6">
        <p>As despesas são só para o administrador.</p>
      </main>
    );
  const sp = await searchParams;
  const today = dateKeyOf(new Date());
  const raw = typeof sp.mes === "string" ? sp.mes : "";
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(raw)
    ? `${raw}-01`
    : `${today.slice(0, 7)}-01`;
  const { expenses, recurring, imports } = await loadExpenses(month);
  const active = expenses.filter((e) => !e.voidedAt);
  const voided = expenses.filter((e) => e.voidedAt);
  const total = active.reduce((a, e) => a + e.amountCents, 0);
  const title = formatMonth(month);
  const nav = (m: string) => `/relatorios/despesas?mes=${m.slice(0, 7)}`;
  const runningRec = recurring.filter((r) => !r.endsOn || r.endsOn >= month);

  const row = (e: ExpenseItem) => (
    <li
      key={e.id}
      data-testid="expense-row"
      className={`flex flex-col gap-1 py-3 ${e.voidedAt ? "opacity-60" : ""}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`font-semibold ${e.voidedAt ? "line-through" : ""}`}>
            {e.description}
          </p>
          <p className="text-sm text-[#5b6b7a]">
            {formatDateKey(e.date)} · {categoryLabel(e.category)}
            {SOURCE[e.source] ? ` · ${SOURCE[e.source]}` : ""}
            {e.note ? ` · ${e.note}` : ""}
          </p>
          {e.voidedAt ? (
            <p className="text-sm text-[#8a1c1c]">Anulada: {e.voidReason}</p>
          ) : null}
        </div>
        <b className="shrink-0 whitespace-nowrap text-[#083050] tabular-nums">
          {formatEuros(e.amountCents)}
        </b>
      </div>
      {e.voidedAt ? null : (
        <VoidExpenseButton id={e.id} label={e.description} />
      )}
    </li>
  );

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 py-6 sm:px-6">
      <h1 className="text-2xl font-semibold">Relatórios</h1>
      <ReportsTabs current="despesas" perms={perms} />
      <div className="flex flex-wrap items-center gap-3">
        <Link
          href={nav(addMonths(month, -1))}
          aria-label="Mês anterior"
          className="flex size-9 items-center justify-center rounded-[10px] bg-white text-[#33475a] ring-1 ring-[#ece9e2] hover:bg-[#f6f5f1]"
        >
          ‹
        </Link>
        <h2 className="text-lg font-semibold" data-testid="expenses-month">
          {title.charAt(0).toUpperCase() + title.slice(1)}
        </h2>
        <Link
          href={nav(addMonths(month, 1))}
          aria-label="Mês seguinte"
          className="flex size-9 items-center justify-center rounded-[10px] bg-white text-[#33475a] ring-1 ring-[#ece9e2] hover:bg-[#f6f5f1]"
        >
          ›
        </Link>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start">
        <section aria-labelledby="exp-list" className={card}>
          <div className="flex items-baseline justify-between gap-3">
            <h3 id="exp-list" className="text-lg font-semibold">
              Despesas do mês
            </h3>
            <b className="text-lg text-[#083050]" data-testid="expenses-total">
              {formatEuros(total)}
            </b>
          </div>
          {active.length ? (
            <ul className="mt-3 flex flex-col divide-y divide-[#f1eee8]">
              {active.map(row)}
            </ul>
          ) : (
            <p className="mt-3 text-[#5b6b7a]">
              Ainda não há despesas neste mês. Registe-as ao lado ou importe o
              ficheiro do contabilista.
            </p>
          )}
          {voided.length ? (
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer font-semibold text-[#5b6b7a]">
                Anuladas ({voided.length})
              </summary>
              <ul className="mt-1 flex flex-col divide-y divide-[#f1eee8]">
                {voided.map(row)}
              </ul>
            </details>
          ) : null}
        </section>

        <section
          aria-labelledby="exp-new"
          className={`${card} order-first lg:order-none`}
        >
          <h3 id="exp-new" className="mb-3 text-lg font-semibold">
            Nova despesa
          </h3>
          <ExpenseForm
            today={month === `${today.slice(0, 7)}-01` ? today : month}
          />
          <p className="mt-3 text-sm text-[#5b6b7a]">
            Só o administrador vê e muda as despesas. Nada se apaga: anula-se
            com motivo. Registe o valor pago, com IVA. Os salários entram como
            um total do mês, com o custo total para a empresa (salário bruto,
            Segurança Social e seguro de acidentes de trabalho).
          </p>
        </section>
      </div>

      <section aria-labelledby="exp-fixed" className={card}>
        <h3 id="exp-fixed" className="text-lg font-semibold">
          Despesas fixas
        </h3>
        <p className="text-sm text-[#5b6b7a]">
          Entram sozinhas todos os meses. Se o valor mudar (ex.: aumento da
          renda), mude-o a partir do mês certo.
        </p>
        {runningRec.length ? (
          <ul className="mt-2 flex flex-col divide-y divide-[#f1eee8]">
            {runningRec.map((r) => (
              <li
                key={r.id}
                data-testid="recurring-row"
                className="flex flex-col gap-1 py-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{r.description}</p>
                    <p className="text-sm text-[#5b6b7a]">
                      {categoryLabel(r.category)} · dia {r.day} · desde{" "}
                      {formatMonth(r.startsOn)}
                      {r.endsOn ? ` · até ${formatMonth(r.endsOn)}` : ""}
                    </p>
                  </div>
                  <b className="shrink-0 whitespace-nowrap text-[#083050] tabular-nums">
                    {formatEuros(r.amountCents)}
                  </b>
                </div>
                <RecurringActions
                  id={r.id}
                  label={r.description}
                  month={month}
                  ended={Boolean(r.endsOn)}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-[#5b6b7a]">
            Nenhuma. Ao registar uma despesa, marque «Repete-se todos os meses».
          </p>
        )}
      </section>

      <section aria-labelledby="exp-import" className={card}>
        <details>
          <summary
            id="exp-import"
            className="cursor-pointer text-lg font-semibold"
          >
            Importar do contabilista (Excel)
          </summary>
          <div className="mt-3">
            <ExpenseImport defaultMonth={month} today={today} />
          </div>
          {imports.length ? (
            <ul className="mt-4 flex flex-col gap-1 text-sm text-[#5b6b7a]">
              {imports.map((i) => (
                <li key={i.id}>
                  {formatDateTime(i.createdAt)} · {i.rows} linhas ·{" "}
                  {formatEuros(i.totalCents)} ·{" "}
                  {i.months.map((m) => formatMonth(m)).join(", ")}
                  {i.replaced ? ` · ${i.replaced} anuladas` : ""}
                </li>
              ))}
            </ul>
          ) : null}
        </details>
      </section>
    </main>
  );
}

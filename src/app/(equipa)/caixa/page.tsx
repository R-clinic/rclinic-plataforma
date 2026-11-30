import type { Metadata } from "next";
import Link from "next/link";
import { CashPending } from "@/components/billing/CashPending";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { cashTotals } from "@/lib/billing/cash";
import { INVOICE_STATE_LABEL } from "@/lib/billing/labels";
import { loadCash } from "@/lib/billing/queries";
import { formatEuros } from "@/lib/money";
import { METHOD_LABEL, type PaymentMethod } from "@/lib/pilates/labels";
import { addDays, dateKeyOf, isDateKey } from "@/lib/time/lisbon";

export const metadata: Metadata = { title: "Caixa" };
export const instant = false;

const dayFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "UTC",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const day = (k: string) => dayFmt.format(new Date(`${k}T00:00:00Z`));

function Tile({
  label,
  value,
  testId,
  note,
}: {
  label: string;
  value: string;
  testId: string;
  note?: string;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl border border-[#e3e7ec] bg-white p-4">
      <span className="text-muted text-sm">{label}</span>
      <span
        className="text-2xl font-semibold tabular-nums"
        data-testid={testId}
      >
        {value}
      </span>
      {note ? <span className="text-muted text-xs">{note}</span> : null}
    </div>
  );
}

/** Caixa: recebimentos de um período, estado das faturas, por faturar e dívidas. */
export default async function CashPage({ searchParams }: PageProps<"/caixa">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  const canEdit = perms.has("payments.manage");
  if (!canEdit && !perms.has("reports.billing"))
    return <p>Não tens permissão para ver a caixa.</p>;

  const sp = await searchParams;
  const today = dateKeyOf(new Date());
  const pick = (v: unknown) =>
    typeof v === "string" && isDateKey(v) ? v : null;
  const from = pick(sp.de) ?? today;
  const to = pick(sp.ate) ?? from;
  const data = await loadCash(from <= to ? from : to, from <= to ? to : from);
  if (!data) return <p>Não foi possível ler a caixa (período até um ano).</p>;
  const t = cashTotals(data.totals);
  const monthStart = `${today.slice(0, 8)}01`;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Caixa</h1>
          <p className="text-muted text-sm">
            {from === to ? day(from) : `${day(from)} a ${day(to)}`}
          </p>
        </div>
        <form className="flex flex-wrap items-end gap-2" action="/caixa">
          <label className="flex flex-col gap-1 text-xs font-semibold">
            De
            <input
              type="date"
              name="de"
              defaultValue={from}
              className="h-10 rounded-lg border border-[#c3ccd5] bg-white px-2 text-sm"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold">
            Até
            <input
              type="date"
              name="ate"
              defaultValue={to}
              className="h-10 rounded-lg border border-[#c3ccd5] bg-white px-2 text-sm"
            />
          </label>
          <button
            type="submit"
            className="h-10 rounded-lg bg-[#083050] px-4 text-sm font-semibold text-white"
          >
            Ver
          </button>
          <Link
            href="/caixa"
            className="flex h-10 items-center rounded-lg border border-[#d5dbe2] bg-white px-3 text-sm font-semibold"
          >
            Hoje
          </Link>
          <Link
            href={`/caixa?de=${addDays(today, -1)}&ate=${addDays(today, -1)}`}
            className="flex h-10 items-center rounded-lg border border-[#d5dbe2] bg-white px-3 text-sm font-semibold"
          >
            Ontem
          </Link>
          <Link
            href={`/caixa?de=${monthStart}&ate=${today}`}
            className="flex h-10 items-center rounded-lg border border-[#d5dbe2] bg-white px-3 text-sm font-semibold"
          >
            Este mês
          </Link>
        </form>
      </div>

      <section
        aria-label="Totais"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        <Tile
          label="Recebido"
          value={formatEuros(t.total)}
          testId="cash-total"
          note={`${t.count} pagamento${t.count === 1 ? "" : "s"}`}
        />
        <Tile
          label={INVOICE_STATE_LABEL.pending}
          value={formatEuros(t.byState.pending)}
          testId="cash-pending"
        />
        <Tile
          label={INVOICE_STATE_LABEL.nif}
          value={formatEuros(t.byState.nif)}
          testId="cash-nif"
        />
        <Tile
          label={INVOICE_STATE_LABEL.final}
          value={formatEuros(t.byState.final)}
          testId="cash-final"
        />
      </section>

      <section aria-labelledby="methods-title" className="flex flex-col gap-2">
        <h2 id="methods-title" className="text-lg font-semibold">
          Por forma de pagamento
        </h2>
        {Object.keys(t.byMethod).length ? (
          <table className="w-full max-w-md text-sm">
            <tbody className="divide-y divide-[#e3e7ec]">
              {(Object.keys(METHOD_LABEL) as PaymentMethod[])
                .filter((m) => t.byMethod[m])
                .map((m) => (
                  <tr key={m}>
                    <th scope="row" className="py-1.5 text-left font-normal">
                      {METHOD_LABEL[m]}
                    </th>
                    <td className="py-1.5 text-right font-semibold tabular-nums">
                      {formatEuros(t.byMethod[m])}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        ) : (
          <p className="text-muted text-sm">Sem recebimentos neste período.</p>
        )}
      </section>

      <CashPending
        pending={data.pending}
        payments={data.payments}
        today={today}
        readOnly={!canEdit}
      />

      <section aria-labelledby="debtors-title" className="flex flex-col gap-2">
        <h2 id="debtors-title" className="text-lg font-semibold">
          Clientes com dívida
        </h2>
        {data.debtors.length ? (
          <ul className="divide-y divide-[#e3e7ec] rounded-xl border border-[#e3e7ec] bg-white">
            {data.debtors.map((d) => (
              <li
                key={d.client_id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm"
              >
                <Link
                  href={`/clientes/${d.client_id}`}
                  className="font-semibold text-[#083050] underline"
                >
                  {d.client_name}
                </Link>
                <span className="font-semibold text-[#8a1c1c] tabular-nums">
                  {formatEuros(d.debt_cents)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted text-sm">Ninguém deve nada.</p>
        )}
      </section>
    </div>
  );
}

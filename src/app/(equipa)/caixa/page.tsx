import type { Metadata } from "next";
import Link from "next/link";
import { CashBoard } from "@/components/billing/CashBoard";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { NewSaleButton } from "@/components/billing/NewSaleButton";
import { SaleDrafts } from "@/components/billing/SaleDrafts";
import type { OpenDraft } from "./actions";
import { createClient } from "@/lib/supabase/server";
import { moloniConfigured } from "@/lib/billing/invoicing";
import { loadCash, loadInvoicingEnabled } from "@/lib/billing/queries";
import { loadOnlinePayments } from "@/lib/payments/queries";
import { addDays, dateKeyOf, isDateKey } from "@/lib/time/lisbon";

export const metadata: Metadata = { title: "Caixa" };
export const instant = false;

const dayFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "UTC",
  weekday: "short",
  day: "numeric",
  month: "short",
});
const shortFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
});
const d = (k: string) => new Date(`${k}T00:00:00Z`);

type Period = "dia" | "semana" | "mes" | "datas";

function rangeFor(period: Period, anchor: string, de: string, ate: string) {
  if (period === "semana") {
    const wd = (d(anchor).getUTCDay() + 6) % 7; // segunda = 0
    const from = addDays(anchor, -wd);
    return { from, to: addDays(from, 6) };
  }
  if (period === "mes") {
    const from = `${anchor.slice(0, 8)}01`;
    const next = new Date(
      Date.UTC(d(from).getUTCFullYear(), d(from).getUTCMonth() + 1, 1),
    );
    return { from, to: addDays(dateKeyOf(next), -1) };
  }
  if (period === "datas")
    return de <= ate ? { from: de, to: ate } : { from: ate, to: de };
  return { from: anchor, to: anchor };
}

/** Livro de caixa: recebimentos, estado das faturas, por faturar e dívidas. */
export default async function CashPage({ searchParams }: PageProps<"/caixa">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  const canEdit = perms.has("payments.manage");
  if (!canEdit && !perms.has("reports.billing"))
    return (
      <main className="p-8">
        <p>Não tens permissão para ver a caixa.</p>
      </main>
    );

  const sp = await searchParams;
  const today = dateKeyOf(new Date());
  const pick = (v: unknown) =>
    typeof v === "string" && isDateKey(v) ? v : null;
  const period: Period =
    sp.periodo === "semana" || sp.periodo === "mes" || sp.periodo === "datas"
      ? sp.periodo
      : pick(sp.de) && pick(sp.ate) && sp.de !== sp.ate
        ? "datas"
        : "dia";
  const anchor = pick(sp.data) ?? pick(sp.de) ?? today;
  const { from, to } = rangeFor(
    period,
    anchor,
    pick(sp.de) ?? anchor,
    pick(sp.ate) ?? anchor,
  );
  const [data, moloniEnabled, online] = await Promise.all([
    loadCash(from, to),
    loadInvoicingEnabled(),
    canEdit ? loadOnlinePayments(from, to) : null,
  ]);
  const drafts: OpenDraft[] = canEdit
    ? (((await (await createClient()).rpc("sale_drafts_open", {})).data ??
        []) as OpenDraft[])
    : [];

  const step = (n: number) => {
    if (period === "semana") return addDays(anchor, 7 * n);
    if (period === "mes") {
      const x = d(`${anchor.slice(0, 8)}01`);
      return dateKeyOf(
        new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + n, 1)),
      );
    }
    return addDays(anchor, n);
  };
  const href = (p: Period, a = anchor) =>
    p === "datas"
      ? `/caixa?periodo=datas&de=${from}&ate=${to}`
      : `/caixa?periodo=${p}&data=${a}`;
  const label =
    period === "dia"
      ? from === today
        ? `Hoje, ${shortFmt.format(d(from))}`
        : dayFmt.format(d(from))
      : `${shortFmt.format(d(from))} – ${shortFmt.format(d(to))}`;
  const seg = (p: Period, text: string) => (
    <Link
      href={href(p)}
      aria-current={period === p ? "page" : undefined}
      className={`flex h-8 items-center rounded-full px-3 text-[13px] ${period === p ? "glass-pill font-bold text-[#083050]" : "font-semibold text-[#4a5b6b]"}`}
    >
      {text}
    </Link>
  );

  return (
    <main className="mx-auto flex w-full max-w-[1240px] flex-col gap-5 px-4 py-6 sm:px-8">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-2 text-2xl font-bold tracking-tight">
          Livro de caixa
        </h1>
        {period !== "datas" ? (
          <div className="flex items-center gap-0.5 rounded-[10px] bg-white p-0.5 ring-1 ring-[#ece9e2]">
            <Link
              href={href(period, step(-1))}
              aria-label="Anterior"
              className="flex size-8 items-center justify-center rounded-lg text-[#33475a] hover:bg-[#f6f5f1]"
            >
              ‹
            </Link>
            <span
              className="px-2 text-[13px] font-bold first-letter:uppercase"
              data-testid="cash-period"
            >
              {label}
            </span>
            <Link
              href={href(period, step(1))}
              aria-label="Seguinte"
              className="flex size-8 items-center justify-center rounded-lg text-[#33475a] hover:bg-[#f6f5f1]"
            >
              ›
            </Link>
          </div>
        ) : (
          <span className="text-[13px] font-bold" data-testid="cash-period">
            {label}
          </span>
        )}
        {anchor !== today || period !== "dia" ? (
          <Link
            href="/caixa"
            className="h-8 rounded-lg px-2.5 pt-1.5 text-[13px] font-bold text-[#083050] hover:bg-white"
          >
            Hoje
          </Link>
        ) : null}
        <nav
          aria-label="Período"
          className="ml-auto flex rounded-[18px] bg-[#f1efe9] p-0.5"
        >
          {seg("dia", "Dia")}
          {seg("semana", "Semana")}
          {seg("mes", "Mês")}
        </nav>
        <details className="relative">
          <summary className="flex h-9 cursor-pointer list-none items-center rounded-[10px] px-3 text-[13px] font-semibold text-[#4a5b6b] hover:bg-white">
            Escolher datas…
          </summary>
          <form
            action="/caixa"
            className="absolute right-0 z-30 mt-1 flex flex-wrap items-end gap-2 rounded-xl bg-white p-3 shadow-[0_16px_40px_rgba(11,31,51,0.18),0_0_0_1px_#ece9e2]"
          >
            <input type="hidden" name="periodo" value="datas" />
            <label className="flex flex-col gap-1 text-xs font-bold">
              De
              <input
                type="date"
                name="de"
                defaultValue={from}
                className="h-9 rounded-lg bg-[#f6f5f1] px-2 text-sm shadow-[inset_0_0_0_1px_#e6e2d9]"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-bold">
              Até
              <input
                type="date"
                name="ate"
                defaultValue={to}
                className="h-9 rounded-lg bg-[#f6f5f1] px-2 text-sm shadow-[inset_0_0_0_1px_#e6e2d9]"
              />
            </label>
            <button
              type="submit"
              className="h-9 rounded-lg bg-[#083050] px-3 text-sm font-bold text-white"
            >
              Ver
            </button>
          </form>
        </details>
        <Link
          href={`/caixa/fecho?data=${period === "dia" ? anchor : today}`}
          className="flex h-9 items-center rounded-[10px] bg-[#f1f4f8] px-3 text-[13px] font-bold text-[#083050]"
          data-testid="cash-closing-link"
        >
          Fecho de caixa
        </Link>
        {canEdit ? (
          <NewSaleButton canCreateClient={perms.has("clients.manage")} />
        ) : null}
      </div>
      <SaleDrafts drafts={drafts} />
      {data ? (
        <CashBoard
          data={data}
          today={today}
          readOnly={!canEdit}
          moloni={{ enabled: moloniEnabled, live: moloniConfigured() }}
          online={online}
        />
      ) : (
        <p>Não foi possível ler a caixa (período até um ano).</p>
      )}
    </main>
  );
}

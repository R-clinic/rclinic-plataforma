import type { Metadata } from "next";
import Link from "next/link";
import { PaymentsBoard } from "@/components/pilates/PaymentsBoard";
import { PilatesMonthsGrid } from "@/components/pilates/PilatesMonthsGrid";
import { formatEuros } from "@/lib/money";
import { groupMonths, monthList, monthsTotals } from "@/lib/pilates/months";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { addMonths, dateKeyOf, formatMonth } from "@/lib/time/lisbon";
import type { PaymentKind, PaymentMethod } from "@/lib/pilates/labels";
import { listPilatesProducts } from "@/lib/pilates/queries";

export const metadata: Metadata = { title: "Pilates — mensalidades" };
export const instant = false;

const MONTHS_SHOWN = 6;
const tab = (on: boolean) =>
  `flex h-9 items-center px-3 text-sm font-semibold no-underline ${on ? "border-b-2 border-[#c89d56] text-[#083050]" : "text-[#4a5b6b]"}`;
const navBtn =
  "flex h-10 items-center rounded-[10px] bg-[#f1f4f8] px-3 text-sm font-semibold text-[#083050] no-underline";
const ym = (v: unknown) =>
  typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? v : null;

export default async function PilatesPaymentsPage({
  searchParams,
}: PageProps<"/aulas/mensalidades">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("payments.manage"))
    return <p>Não tens permissão para ver os pagamentos.</p>;
  const sp = await searchParams;
  const today = dateKeyOf(new Date());
  const many = sp.vista === "meses";
  const month = ym(sp.mes) ?? today.slice(0, 7);
  const first = `${month}-01`;

  const views = (
    <nav
      aria-label="Vista das mensalidades"
      className="flex flex-wrap items-center gap-1 border-b border-[#ece9e2]"
    >
      <Link
        href={`/aulas/mensalidades?mes=${month}`}
        className={tab(!many)}
        aria-current={!many ? "page" : undefined}
      >
        Um mês
      </Link>
      <Link
        href="/aulas/mensalidades?vista=meses"
        className={tab(many)}
        aria-current={many ? "page" : undefined}
      >
        Vários meses
      </Link>
    </nav>
  );

  const supabase = await createClient();
  if (many) {
    const from = `${ym(sp.desde) ?? addMonths(`${today.slice(0, 7)}-01`, -2).slice(0, 7)}-01`;
    const months = monthList(from, MONTHS_SHOWN);
    const { data, error } = await supabase.rpc("pilates_months_grid", {
      p_from: months[0],
      p_to: months[months.length - 1],
    });
    const rows = groupMonths(data ?? []);
    const t = monthsTotals(rows);
    const go = (n: number) =>
      `/aulas/mensalidades?vista=meses&desde=${addMonths(from, n).slice(0, 7)}`;
    return (
      <div className="flex flex-col gap-5">
        {views}
        <div className="flex flex-wrap items-center gap-2">
          <Link href={go(-MONTHS_SHOWN)} className={navBtn}>
            ← Anteriores
          </Link>
          <Link href="/aulas/mensalidades?vista=meses" className={navBtn}>
            Hoje
          </Link>
          <Link href={go(MONTHS_SHOWN)} className={navBtn}>
            Seguintes →
          </Link>
          <p className="ml-auto text-sm" data-testid="months-totals">
            Em dívida:{" "}
            <strong className="text-[#8a1c1c]">
              {formatEuros(t.dueCents)}
            </strong>{" "}
            ({t.debtors} {t.debtors === 1 ? "cliente" : "clientes"}) · Pago:{" "}
            <strong>{formatEuros(t.paidCents)}</strong>
          </p>
        </div>
        {error ? (
          <p role="alert">Não foi possível ler as mensalidades.</p>
        ) : (
          <PilatesMonthsGrid rows={rows} months={months} today={today} />
        )}
        <p className="text-muted text-sm">
          <strong>Em dívida</strong> = passou o dia limite do mês sem pagamento
          (Definições → Pilates). <strong>Por pagar</strong> = ainda dentro do
          prazo. Registar aqui não emite fatura: emite a fatura-recibo no
          programa de faturação.
        </p>
      </div>
    );
  }

  const [{ data: rows }, { data: recent }, products] = await Promise.all([
    supabase.rpc("pilates_monthly_status", { p_month: first }),
    supabase
      .from("manual_payments")
      .select(
        "id, kind, amount_cents, method, paid_on, voided_at, void_reason, note, item_name, period_month, client:clients(full_name)",
      )
      .order("created_at", { ascending: false })
      .limit(30),
    listPilatesProducts({ activeOnly: true }),
  ]);

  return (
    <div className="flex flex-col gap-5">
      {views}
      <form
        action="/aulas/mensalidades"
        className="flex items-end gap-2 text-sm"
      >
        <label className="flex flex-col gap-1">
          Mês
          <input
            type="month"
            name="mes"
            defaultValue={month}
            className="h-11 rounded-xl border border-[#c3ccd5] px-3"
          />
        </label>
        <button
          type="submit"
          className="h-11 rounded-xl border border-[#083050] px-4 font-semibold text-[#083050]"
        >
          Ver
        </button>
      </form>
      <PaymentsBoard
        monthLabel={formatMonth(first)}
        periodMonth={first}
        today={today}
        canManagePlans={perms.has("pilates.manage")}
        canCreateClient={perms.has("clients.manage")}
        products={products}
        rows={(rows ?? []).map((r) => ({
          planId: r.plan_id,
          clientId: r.client_id,
          clientName: r.client_name,
          classesPerWeek: r.classes_per_week,
          priceCents: r.monthly_price_cents,
          paidCents: r.paid_cents,
          paymentId: r.payment_id,
          productName: r.product_name,
          priceReason: r.price_reason,
        }))}
        recent={(recent ?? []).map((p) => ({
          id: p.id,
          clientName:
            (Array.isArray(p.client) ? p.client[0] : p.client)?.full_name ??
            "—",
          kind: p.kind as PaymentKind,
          amountCents: p.amount_cents,
          method: p.method as PaymentMethod,
          paidOn: p.paid_on,
          voided: !!p.voided_at,
          voidReason: p.void_reason,
          note: p.note,
          itemName: p.item_name,
          periodMonth: p.period_month,
        }))}
      />
    </div>
  );
}

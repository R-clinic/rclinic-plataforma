import type { Metadata } from "next";
import { PaymentsBoard } from "@/components/pilates/PaymentsBoard";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { dateKeyOf, formatMonth } from "@/lib/time/lisbon";
import type { PaymentKind, PaymentMethod } from "@/lib/pilates/labels";
import { listPilatesProducts } from "@/lib/pilates/queries";

export const metadata: Metadata = { title: "Pilates — mensalidades" };
export const instant = false;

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
  const month =
    typeof sp.mes === "string" && /^\d{4}-\d{2}$/.test(sp.mes)
      ? sp.mes
      : today.slice(0, 7);
  const first = `${month}-01`;

  const supabase = await createClient();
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

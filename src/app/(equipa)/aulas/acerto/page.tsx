import type { Metadata } from "next";
import { AdjustmentTable } from "@/components/pilates/AdjustmentTable";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { dateKeyOf } from "@/lib/time/lisbon";

export const metadata: Metadata = { title: "Pilates — acerto anual" };
export const instant = false;

export default async function PilatesAdjustmentPage({
  searchParams,
}: PageProps<"/aulas/acerto">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("payments.manage"))
    return <p>Não tens permissão para ver os pagamentos.</p>;
  const sp = await searchParams;
  const today = dateKeyOf(new Date());
  const year =
    typeof sp.ano === "string" && /^\d{4}$/.test(sp.ano)
      ? Number(sp.ano)
      : Number(today.slice(0, 4));
  const supabase = await createClient();
  const { data } = await supabase.rpc("pilates_annual_adjustment", {
    p_year: year,
  });

  return (
    <div className="flex flex-col gap-4">
      <form action="/aulas/acerto" className="flex items-end gap-2 text-sm">
        <label className="flex flex-col gap-1">
          Ano
          <input
            name="ano"
            inputMode="numeric"
            defaultValue={year}
            className="h-11 w-28 rounded-xl border border-[#c3ccd5] px-3"
          />
        </label>
        <button
          type="submit"
          className="h-11 rounded-xl border border-[#083050] px-4 font-semibold text-[#083050]"
        >
          Ver
        </button>
      </form>
      <p className="text-muted text-sm">
        A mensalidade inclui 4 aulas por mês por cada vez por semana. Aqui
        conta-se quantas aulas cada pessoa teve no seu lugar fixo (as que a
        clínica cancelou não contam) e quanto falta pagar pelas aulas a mais. O
        valor é uma sugestão: confirma antes de cobrar. A forma de faturar o
        acerto está a ser confirmada com o contabilista.
      </p>
      <AdjustmentTable
        year={year}
        today={today}
        rows={(data ?? []).map((r) => ({
          clientId: r.client_id,
          clientName: r.client_name,
          included: r.included,
          scheduled: r.scheduled,
          extra: r.extra,
          suggestedCents: r.suggested_cents,
          paidCents: r.paid_cents,
        }))}
      />
    </div>
  );
}

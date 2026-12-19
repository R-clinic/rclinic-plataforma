import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CompanyStamp } from "@/components/print/CompanyStamp";
import { Letterhead } from "@/components/print/Letterhead";
import { PrintButton } from "@/components/print/PrintButton";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { isUuid } from "@/lib/agenda/booking";
import { currentInsurances } from "@/lib/insurance/insurance";
import { loadClientInsurances } from "@/lib/insurance/queries";
import { buildReimbursement } from "@/lib/insurance/reimbursement";
import { formatEuros } from "@/lib/money";
import { clinicInfo } from "@/lib/site/clinic-info";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatDateKey, formatFullDate } from "@/lib/time/format";
import { addDays, dateKeyOf, fromLocal, isDateKey } from "@/lib/time/lisbon";

export const metadata: Metadata = { title: "Declaração para reembolso" };
export const instant = false;

const field =
  "h-10 rounded-[10px] border-0 bg-[#f6f5f1] px-2 font-normal shadow-[inset_0_0_0_1px_#e6e2d9]";

/**
 * Declaração para o utente pedir o reembolso ao seguro/subsistema: sessões feitas
 * («Chegou»/«Concluída») num período, código do serviço, valor pago e fatura-recibo.
 * Sem diagnóstico nem nada clínico. Lê pagamentos → só com `payments.manage`.
 */
export default async function ReimbursementPage({
  params,
  searchParams,
}: PageProps<"/clientes/[id]/reembolso">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const perms = await getMyPermissions();
  if (!perms.has("payments.manage"))
    return (
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <p>Não tens permissão para emitir esta declaração.</p>
      </main>
    );

  const sp = await searchParams;
  const today = dateKeyOf(new Date());
  const from =
    typeof sp.de === "string" && isDateKey(sp.de) ? sp.de : addDays(today, -90);
  const to =
    typeof sp.ate === "string" && isDateKey(sp.ate) && sp.ate >= from
      ? sp.ate
      : today;

  const supabase = await createClient();
  const [{ data: client }, insurances, info] = await Promise.all([
    supabase
      .from("clients")
      .select("id, full_name, nif")
      .eq("id", id)
      .maybeSingle(),
    loadClientInsurances(id),
    clinicInfo(),
  ]);
  if (!client) notFound();
  const current = currentInsurances(insurances, to);
  const chosen =
    typeof sp.seguro === "string"
      ? sp.seguro === "nenhum"
        ? null
        : (insurances.find((i) => i.id === sp.seguro) ?? current[0] ?? null)
      : (current[0] ?? null);

  const { data: appts } = await supabase
    .from("appointments")
    .select(
      "id, starts_at, client_pack_id, service:services(name, insurance_code)",
    )
    .eq("client_id", id)
    .in("status", ["arrived", "completed"])
    .gte("starts_at", fromLocal(from).toISOString())
    .lt("starts_at", fromLocal(addDays(to, 1)).toISOString())
    .order("starts_at")
    .limit(200);
  const sessions = (appts ?? []).map((a) => ({
    id: a.id,
    startsAt: a.starts_at,
    serviceName: a.service?.name ?? "—",
    code: a.service?.insurance_code ?? null,
    packId: a.client_pack_id,
  }));
  const apptIds = sessions.map((s) => s.id);
  const packIds = [
    ...new Set(sessions.map((s) => s.packId).filter((p): p is string => !!p)),
  ];
  const [byAppt, byPack, packs] = await Promise.all([
    apptIds.length
      ? supabase
          .from("manual_payments")
          .select(
            "appointment_id, client_pack_id, amount_cents, paid_on, payment_invoices(number, voided_at)",
          )
          .in("appointment_id", apptIds)
          .is("voided_at", null)
      : Promise.resolve({ data: [] }),
    packIds.length
      ? supabase
          .from("manual_payments")
          .select(
            "appointment_id, client_pack_id, amount_cents, paid_on, payment_invoices(number, voided_at)",
          )
          .in("client_pack_id", packIds)
          .is("appointment_id", null)
          .is("voided_at", null)
      : Promise.resolve({ data: [] }),
    packIds.length
      ? supabase.from("client_packs").select("id, name").in("id", packIds)
      : Promise.resolve({ data: [] }),
  ]);
  const payments = [...(byAppt.data ?? []), ...(byPack.data ?? [])].map(
    (p) => ({
      appointmentId: p.appointment_id,
      packId: p.client_pack_id,
      amountCents: p.amount_cents,
      paidOn: p.paid_on,
      invoiceNumber:
        (p.payment_invoices ?? []).find((i) => !i.voided_at)?.number ?? null,
    }),
  );
  const r = buildReimbursement(
    sessions,
    payments,
    Object.fromEntries((packs.data ?? []).map((p) => [p.id, p.name])),
  );
  const company = info?.company_name || "Rclinic";

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-6 sm:px-6 print:max-w-none print:p-0">
      <div className="flex flex-col gap-3 print:hidden">
        <Link
          href={`/clientes/${id}`}
          className="text-sm font-semibold underline"
        >
          ← {client.full_name}
        </Link>
        <form className="shadow-card flex flex-wrap items-end gap-3 rounded-2xl bg-white p-4 text-sm">
          <label className="flex flex-col gap-1 font-semibold">
            De
            <input
              type="date"
              name="de"
              defaultValue={from}
              className={field}
            />
          </label>
          <label className="flex flex-col gap-1 font-semibold">
            Até
            <input type="date" name="ate" defaultValue={to} className={field} />
          </label>
          <label className="flex min-w-[12rem] flex-1 flex-col gap-1 font-semibold">
            Seguro ou subsistema
            <select
              name="seguro"
              defaultValue={chosen?.id ?? "nenhum"}
              className={field}
            >
              <option value="nenhum">Não indicar</option>
              {insurances.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.insurerName}
                  {i.memberNumber ? ` — n.º ${i.memberNumber}` : ""}
                  {i.isActive ? "" : " (antigo)"}
                </option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            className="h-10 rounded-[10px] bg-[#f1f4f8] px-3 font-semibold text-[#083050]"
          >
            Atualizar
          </button>
          {r.rows.length ? <PrintButton /> : null}
        </form>
        {r.unpaid ? (
          <p
            role="alert"
            data-testid="reimb-unpaid"
            className="rounded-xl bg-[#fbf6ec] p-3 text-sm"
          >
            {r.unpaid === 1
              ? "Há 1 sessão sem pagamento registado"
              : `Há ${r.unpaid} sessões sem pagamento registado`}
            : aparece com «—» e não entra no total.
          </p>
        ) : null}
        {r.rows.some((x) => !x.code) ? (
          <p className="text-muted text-sm">
            Os serviços sem código ficam sem código. O código de cada serviço
            põe-se em Definições → Serviços.
          </p>
        ) : null}
      </div>

      {r.rows.length ? (
        <article
          data-testid="printable"
          className="flex min-h-[27cm] flex-col gap-6 bg-white p-10 text-[15px] leading-7 text-[#0b1f33] shadow-sm print:min-h-0 print:p-0 print:shadow-none"
        >
          <Letterhead info={info} />
          <h1 className="text-center text-xl font-semibold tracking-wide uppercase">
            Declaração para reembolso
          </h1>
          <p>
            Para efeitos de pedido de reembolso
            {chosen ? (
              <>
                {" "}
                junto de <strong>{chosen.insurerName}</strong>
                {chosen.memberNumber
                  ? ` (n.º de beneficiário ${chosen.memberNumber})`
                  : ""}
              </>
            ) : null}
            , declara-se que <strong>{client.full_name}</strong>
            {client.nif ? `, NIF ${client.nif},` : ""} realizou nas instalações
            da {company} as sessões abaixo, entre {formatDateKey(from)} e{" "}
            {formatDateKey(to)}.
          </p>
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#0b1f33] text-left">
                <th className="py-1 pr-2">Data</th>
                <th className="py-1 pr-2">Serviço</th>
                <th className="py-1 pr-2">Código</th>
                <th className="py-1 pr-2 text-right">Valor pago</th>
                <th className="py-1">Fatura-recibo</th>
              </tr>
            </thead>
            <tbody>
              {r.rows.map((x) => (
                <tr key={x.id} className="border-b border-[#e6e2d9] align-top">
                  <td className="py-1 pr-2 tabular-nums">
                    {formatDate(new Date(x.startsAt))}
                  </td>
                  <td className="py-1 pr-2">{x.serviceName}</td>
                  <td className="py-1 pr-2 tabular-nums">{x.code ?? "—"}</td>
                  <td className="py-1 pr-2 text-right tabular-nums">
                    {x.packName
                      ? `Pack «${x.packName}»`
                      : x.paidCents
                        ? formatEuros(x.paidCents)
                        : "—"}
                  </td>
                  <td className="py-1 tabular-nums">
                    {x.invoices.join(", ") || "—"}
                  </td>
                </tr>
              ))}
              {r.packs.map((p) => (
                <tr
                  key={p.name}
                  className="border-b border-[#e6e2d9] align-top"
                >
                  <td className="py-1 pr-2" colSpan={3}>
                    Pagamento do pack «{p.name}»
                  </td>
                  <td className="py-1 pr-2 text-right tabular-nums">
                    {p.paidCents ? formatEuros(p.paidCents) : "—"}
                  </td>
                  <td className="py-1 tabular-nums">
                    {p.invoices.join(", ") || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-semibold">
                <td className="py-1 pr-2" colSpan={3}>
                  Total pago ({r.rows.length}{" "}
                  {r.rows.length === 1 ? "sessão" : "sessões"})
                </td>
                <td className="py-1 pr-2 text-right tabular-nums">
                  {formatEuros(r.totalCents)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
          <p className="text-sm">
            Esta declaração não substitui as faturas-recibo, que devem
            acompanhar o pedido de reembolso.
          </p>
          <footer className="mt-auto flex flex-col gap-1 pt-12 text-sm">
            <p>
              {info?.city ? `${info.city}, ` : ""}
              {formatFullDate(new Date())}
            </p>
            <div className="mt-10 flex flex-wrap items-end justify-between gap-6">
              <div className="w-72 border-t border-[#0b1f33] pt-1">
                <p className="font-semibold">{session.staff.fullName}</p>
                <p>Pela {company}</p>
              </div>
              <CompanyStamp info={info} />
            </div>
          </footer>
        </article>
      ) : (
        <p className="shadow-card rounded-2xl bg-white p-5 text-sm">
          Sem sessões feitas («Chegou» ou «Concluída») entre{" "}
          {formatDateKey(from)} e {formatDateKey(to)}.
        </p>
      )}
    </main>
  );
}

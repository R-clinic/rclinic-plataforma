import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppointmentDocumentForm } from "@/components/agenda/AppointmentDocumentForm";
import { getStaffSession } from "@/lib/auth/staff";
import { isUuid } from "@/lib/agenda/booking";
import {
  documentBlockText,
  documentRoute,
  parseDocumentAccess,
  type AppointmentDocument,
} from "@/lib/clinical/document-access";
import { currentInsurances } from "@/lib/insurance/insurance";
import { loadClientInsurances } from "@/lib/insurance/queries";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/time/format";
import { dateKeyOf } from "@/lib/time/lisbon";

export const metadata: Metadata = { title: "Documento da marcação" };
export const instant = false;

const KINDS: Record<string, AppointmentDocument> = {
  inaptidao: "unfitness",
  "pedido-sessoes": "session_request",
};

/**
 * Declaração de inaptidão ou pedido de sessões a partir da marcação, para quem
 * não o faz na ficha clínica: administrador e receção (sempre) e outros
 * profissionais com motivo. Não mostra nada da ficha clínica; fica registado.
 */
export default async function AppointmentDocumentPage({
  params,
  searchParams,
}: PageProps<"/agenda/documento/[id]">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const sp = await searchParams;
  const kind = KINDS[typeof sp.tipo === "string" ? sp.tipo : ""];
  if (!kind) notFound();

  const supabase = await createClient();
  const [{ data: a }, { data: rawAccess }] = await Promise.all([
    supabase
      .from("appointments")
      .select(
        "id, client_id, starts_at, status, client:clients(full_name, sex), service:services(discipline:disciplines(name))",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase.rpc("appointment_document_access", { p_appointment: id }),
  ]);
  if (!a) notFound();
  const access = parseDocumentAccess(rawAccess);
  const route = access ? documentRoute(kind, access) : null;
  const day = dateKeyOf(new Date(a.starts_at));
  const title =
    kind === "unfitness"
      ? "Declaração de inaptidão temporária"
      : "Pedido de sessões de fisioterapia";
  const insurances =
    kind === "session_request"
      ? currentInsurances(
          await loadClientInsurances(a.client_id).catch(() => []),
          dateKeyOf(new Date()),
        ).map((i) => ({ name: i.insurerName, memberNumber: i.memberNumber }))
      : [];

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-6 sm:px-6">
      <div>
        <Link
          href={`/agenda?vista=dia&data=${day}`}
          className="text-[13px] font-semibold text-[#5b6b7a] no-underline hover:underline"
        >
          ‹ Agenda
        </Link>
        <h1 className="mt-1.5 text-[28px] font-bold tracking-tight">{title}</h1>
        <p className="text-sm text-[#5b6b7a]">
          {a.client?.full_name ?? "—"} · marcação de{" "}
          {formatDate(new Date(a.starts_at))}
          {a.service?.discipline?.name ? ` · ${a.service.discipline.name}` : ""}
        </p>
      </div>
      {!route || route.route === "blocked" ? (
        <p
          role="alert"
          className="rounded-xl bg-[#fff4e0] p-3 text-sm text-[#6b4500]"
        >
          {route?.route === "blocked"
            ? documentBlockText(kind, route.reason)
            : "O teu acesso não inclui emitir este documento."}
        </p>
      ) : (
        <AppointmentDocumentForm
          appointmentId={a.id}
          kind={kind}
          title={title}
          clientName={a.client?.full_name ?? ""}
          clientSex={a.client?.sex ?? null}
          disciplineName={a.service?.discipline?.name ?? ""}
          day={day}
          needsReason={route.route === "appointment" && route.needsReason}
          insurances={insurances}
        />
      )}
    </main>
  );
}

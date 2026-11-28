import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ConsentRevoke } from "@/components/clinical/ConsentRevoke";
import { Letterhead } from "@/components/print/Letterhead";
import { PrintButton } from "@/components/print/PrintButton";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { isUuid } from "@/lib/agenda/booking";
import {
  CONSENT_RELATION_LABEL,
  type ConsentRelation,
} from "@/lib/clinical/types";
import { createClient } from "@/lib/supabase/server";
import { clinicInfo } from "@/lib/site/clinic-info";

export const metadata: Metadata = { title: "Consentimento assinado" };
export const instant = false;

const dateTimeFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

type Consent = {
  id: string;
  client_id: string;
  client_name: string;
  title: string;
  body: string;
  version: number;
  signer_name: string;
  signer_relation: ConsentRelation;
  signed_at: string;
  signature_base64: string;
  witness: string;
  revoked_at: string | null;
  revoke_reason: string | null;
};

/** Consentimento assinado (texto da versão assinada + assinatura). Abertura registada. */
export default async function ConsentPage({
  params,
  searchParams,
}: PageProps<"/clientes/[id]/consentimento/[consentId]">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const { id, consentId } = await params;
  if (!isUuid(id) || !isUuid(consentId)) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("consent_get", {
    p_id: consentId,
  });
  if (error || !data) notFound();
  const c = data as unknown as Consent;
  if (c.client_id !== id) notFound();
  const [info, perms] = await Promise.all([clinicInfo(), getMyPermissions()]);
  const justSigned = (await searchParams).assinado === "1";

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-6 sm:px-6 print:max-w-none print:p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href={`/clientes/${id}`}
          className="text-sm font-semibold underline"
        >
          ← {c.client_name}
        </Link>
        <div className="flex gap-2">
          <PrintButton />
          {!c.revoked_at &&
          (perms.has("clients.manage") || perms.has("clinical.access")) ? (
            <ConsentRevoke id={c.id} />
          ) : null}
        </div>
      </div>
      {justSigned ? (
        <p
          role="status"
          className="rounded-xl bg-[#e8f4ee] p-3 text-sm text-[#1f5139] print:hidden"
        >
          Consentimento assinado e guardado.
        </p>
      ) : null}
      <article
        data-testid="printable"
        className="flex flex-col gap-5 bg-white p-10 text-[15px] leading-7 text-[#0b1f33] shadow-sm print:p-0 print:shadow-none"
      >
        <Letterhead info={info} />
        {c.revoked_at ? (
          <p className="rounded-xl border-2 border-[#8a1c1c] p-3 font-semibold text-[#8a1c1c]">
            REVOGADO a {dateTimeFmt.format(new Date(c.revoked_at))}
            {c.revoke_reason ? ` — ${c.revoke_reason}` : ""}
          </p>
        ) : null}
        <h1 className="text-xl font-semibold">{c.title}</h1>
        <p className="text-sm">
          <strong>Utente:</strong> {c.client_name} · versão {c.version} do texto
        </p>
        <div className="whitespace-pre-wrap">{c.body}</div>
        <div className="mt-6 flex flex-col gap-1 text-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`data:image/png;base64,${c.signature_base64}`}
            alt={`Assinatura de ${c.signer_name}`}
            className="h-28 w-auto max-w-xs self-start border-b border-[#0b1f33]"
          />
          <p className="font-semibold">{c.signer_name}</p>
          <p>
            {CONSENT_RELATION_LABEL[c.signer_relation]} · assinado a{" "}
            {dateTimeFmt.format(new Date(c.signed_at))} na presença de{" "}
            {c.witness}
          </p>
        </div>
      </article>
    </main>
  );
}

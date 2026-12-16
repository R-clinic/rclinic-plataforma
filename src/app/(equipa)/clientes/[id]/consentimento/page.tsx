import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ConsentSigner } from "@/components/clinical/ConsentSigner";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { isUuid } from "@/lib/agenda/booking";
import { getClient } from "@/lib/clients/queries";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Assinar consentimento" };
export const instant = false;

/** Modo tablet: o utente lê e assina o consentimento informado. */
export default async function ConsentSignPage({
  params,
}: PageProps<"/clientes/[id]/consentimento">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const perms = await getMyPermissions();
  const client = await getClient(id);
  if (!client) notFound();
  const supabase = await createClient();
  const { data: templates } = await supabase
    .from("consent_templates")
    .select("id, name, body, version")
    .eq("is_active", true)
    .order("name");

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5 px-4 py-6 sm:px-6">
      <Link
        href={`/clientes/${id}?separador=comunicacoes`}
        className="text-sm font-semibold underline"
      >
        ← {client.full_name}
      </Link>
      <h1 className="text-2xl font-semibold">
        Consentimento — {client.full_name}
      </h1>
      {!perms.has("clients.manage") && !perms.has("clinical.access") ? (
        <p>Não tens permissão para recolher consentimentos.</p>
      ) : templates?.length ? (
        <ConsentSigner
          clientId={id}
          clientName={client.full_name}
          templates={templates}
        />
      ) : (
        <p>
          Ainda não há textos de consentimento. Cria-os em Definições → Clínica
          → Textos de consentimento.
        </p>
      )}
    </main>
  );
}

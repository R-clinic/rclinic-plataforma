import { formatFullDate } from "@/lib/time/format";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CompanyStamp } from "@/components/print/CompanyStamp";
import { Letterhead } from "@/components/print/Letterhead";
import type { DocumentKind } from "@/lib/clinical/types";
import { PrintButton } from "@/components/print/PrintButton";
import { SendEmailButton } from "@/components/print/SendEmailButton";
import { SentEmails } from "@/components/print/SentEmails";
import { sendClinicalDocumentEmailAction } from "@/app/(equipa)/agenda/declaracao/actions";
import { getStaffSession } from "@/lib/auth/staff";
import { isUuid } from "@/lib/agenda/booking";
import { createClient } from "@/lib/supabase/server";
import { clinicInfo } from "@/lib/site/clinic-info";

export const metadata: Metadata = { title: "Documento clínico" };
export const instant = false;

const day = (d: string) =>
  `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

type Doc = {
  id: string;
  kind: DocumentKind;
  title: string;
  body: string;
  period_from: string | null;
  period_to: string | null;
  created_at: string;
  client_name: string;
  client_birth_date: string | null;
  discipline: string;
  author: string;
  author_professional_id: string | null;
  /** Quem assina é da especialidade do documento (a receção não é). */
  author_in_discipline?: boolean;
  /** Emitido a partir de uma marcação (quem o fez pode não ver a ficha clínica). */
  appointment_id?: string | null;
};

/** Documento emitido (relatório ou declaração), pronto a imprimir. A abertura fica registada. */
export default async function ClinicalDocumentPage({
  params,
}: PageProps<"/clientes/[id]/clinica/documento/[docId]">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const { id, docId } = await params;
  if (!isUuid(id) || !isUuid(docId)) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("clinical_document_get", {
    p_id: docId,
  });
  if (error || !data)
    return (
      <main className="flex-1 px-4 py-8 sm:px-6">
        <p>Não tens acesso a este documento.</p>
      </main>
    );
  const doc = data as unknown as Doc;
  const [info, { data: sent }] = await Promise.all([
    clinicInfo(),
    supabase.rpc("document_emails_list", {
      p_appointment: null as unknown as string,
      p_document: docId,
    }),
  ]);

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-6 sm:px-6 print:max-w-none print:p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        {doc.appointment_id ? (
          <Link href="/agenda" className="text-sm font-semibold underline">
            ← Agenda
          </Link>
        ) : (
          <Link
            href={`/clientes/${id}/clinica`}
            className="text-sm font-semibold underline"
          >
            ← Ficha clínica
          </Link>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <PrintButton />
          <SendEmailButton
            action={sendClinicalDocumentEmailAction.bind(null, docId)}
          />
        </div>
        <SentEmails rows={sent ?? []} />
      </div>
      <article
        data-testid="printable"
        className="flex min-h-[27cm] flex-col gap-6 bg-white p-10 text-[15px] leading-7 text-[#0b1f33] shadow-sm print:min-h-0 print:p-0 print:shadow-none"
      >
        <Letterhead info={info} />
        <h1 className="text-center text-xl font-semibold tracking-wide uppercase">
          {doc.title}
        </h1>
        <p className="text-sm">
          <strong>Utente:</strong> {doc.client_name}
          {doc.client_birth_date
            ? ` · data de nascimento ${day(doc.client_birth_date)}`
            : ""}
        </p>
        <div className="whitespace-pre-wrap">{doc.body}</div>
        <footer className="mt-auto flex flex-col gap-1 pt-12 text-sm">
          <p>
            {info?.city ? `${info.city}, ` : ""}
            {formatFullDate(new Date(doc.created_at))}
          </p>
          <div className="mt-10 flex flex-wrap items-end justify-between gap-6">
            <div className="w-72 border-t border-[#0b1f33] pt-1">
              <p className="font-semibold">{doc.author}</p>
              <p>
                {doc.author_in_discipline === false
                  ? `Pela ${info?.company_name || "Rclinic"}`
                  : doc.discipline}
                {doc.author_professional_id
                  ? ` · Cédula profissional n.º ${doc.author_professional_id}`
                  : ""}
              </p>
            </div>
            <CompanyStamp info={info} />
          </div>
        </footer>
      </article>
    </main>
  );
}

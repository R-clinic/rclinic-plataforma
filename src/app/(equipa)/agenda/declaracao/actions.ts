"use server";

import { refresh } from "next/cache";
import { getStaffSession } from "@/lib/auth/staff";
import { isUuid } from "@/lib/agenda/booking";
import { presenceSegments, presenceTimes } from "@/lib/agenda/presence";
import { documentEmail } from "@/lib/messages/document-email";
import { providersFromEnv } from "@/lib/messages/providers";
import { buildDeclarationPdf, textParagraphs } from "@/lib/print/pdf";
import { clinicInfo } from "@/lib/site/clinic-info";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { formatFullDate } from "@/lib/time/format";
import { dateKeyOf } from "@/lib/time/lisbon";

export type SendState = { ok: boolean; message: string } | null;

const ERRORS: Record<string, string> = {
  doc_email_no_email:
    "O cliente não tem email na ficha. Acrescente-o na ficha do cliente e tente outra vez.",
  doc_email_status:
    "Só se envia a declaração quando a marcação está como «Chegou» ou «Concluída».",
  doc_email_hours: "Confirme as horas da declaração.",
};

function startError(error: { code?: string; hint?: string } | null): string {
  if (error?.hint && ERRORS[error.hint]) return ERRORS[error.hint];
  if (error?.code === "42501" || error?.code === "P0002")
    return "Não tem acesso a este documento.";
  return "Não foi possível enviar. Tente outra vez.";
}

/**
 * Declaração de presença → PDF → email da ficha. Usa os campos do formulário da
 * página (acompanhante, especialidade, horas), por isso envia o que se escolheu.
 */
export async function sendPresenceEmailAction(
  _prev: SendState,
  form: FormData,
): Promise<SendState> {
  const session = await getStaffSession();
  if (session.state !== "ok")
    return { ok: false, message: "Sessão terminada." };
  const id = String(form.get("marcacao") ?? "");
  if (!isUuid(id)) return { ok: false, message: "Pedido inválido." };
  const companion = String(form.get("acompanhante") ?? "")
    .trim()
    .slice(0, 120);
  const withSpecialty = form.get("especialidade") === "1";

  const supabase = await createClient();
  const { data: a } = await supabase
    .from("appointments")
    .select(
      "id, starts_at, ends_at, client:clients(full_name), service:services(discipline:disciplines(name))",
    )
    .eq("id", id)
    .maybeSingle();
  if (!a) return { ok: false, message: "Não tem acesso a esta marcação." };
  const times = presenceTimes(
    new Date(a.starts_at),
    new Date(a.ends_at),
    form.get("inicio"),
    form.get("fim"),
  );
  if (times.invalid)
    return {
      ok: false,
      message: "A hora de fim tem de ser depois da hora de início.",
    };

  const { data: rowId, error } = await supabase.rpc("document_email_start", {
    p_kind: "presence",
    p_appointment: id,
    p_document: null as unknown as string,
    p_from: times.from.toISOString(),
    p_to: times.to.toISOString(),
    p_companion: Boolean(companion),
    p_specialty: withSpecialty,
  });
  if (error || !rowId) return { ok: false, message: startError(error) };

  const info = await clinicInfo();
  const company = info?.company_name || "Rclinic";
  const discipline = a.service?.discipline?.name ?? "";
  const pdf = await buildDeclarationPdf({
    info,
    title: "Declaração de presença",
    paragraphs: [
      presenceSegments({
        client: a.client?.full_name ?? "—",
        companion,
        company,
        from: times.from,
        to: times.to,
        discipline: withSpecialty && discipline ? discipline : null,
      }),
    ],
    placeDate: `${info?.city ? `${info.city}, ` : ""}${formatFullDate(new Date())}`,
    signer: session.staff.fullName,
    signerLine: `Pela ${company}`,
  });
  return deliver(rowId as string, pdf);
}

type Doc = {
  title: string;
  body: string;
  created_at: string;
  client_name: string;
  client_birth_date: string | null;
  discipline: string;
  author: string;
  author_professional_id: string | null;
  author_in_discipline?: boolean;
};

const day = (d: string) =>
  `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

/** Documento emitido (inaptidão, pedido de sessões, relatório) → PDF → email da ficha. */
export async function sendClinicalDocumentEmailAction(
  documentId: string,
  _prev: SendState,
): Promise<SendState> {
  const session = await getStaffSession();
  if (session.state !== "ok")
    return { ok: false, message: "Sessão terminada." };
  if (!isUuid(documentId)) return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { data: rowId, error } = await supabase.rpc("document_email_start", {
    p_kind: "clinical",
    p_appointment: null as unknown as string,
    p_document: documentId,
  });
  if (error || !rowId) return { ok: false, message: startError(error) };
  const { data } = await supabase.rpc("clinical_document_get", {
    p_id: documentId,
  });
  if (!data) return { ok: false, message: "Não tem acesso a este documento." };
  const doc = data as unknown as Doc;
  const info = await clinicInfo();
  const company = info?.company_name || "Rclinic";
  const pdf = await buildDeclarationPdf({
    info,
    title: doc.title,
    subject: [
      { text: "Utente: ", bold: true },
      {
        text: `${doc.client_name}${doc.client_birth_date ? ` · data de nascimento ${day(doc.client_birth_date)}` : ""}`,
      },
    ],
    paragraphs: textParagraphs(doc.body),
    placeDate: `${info?.city ? `${info.city}, ` : ""}${formatFullDate(new Date(doc.created_at))}`,
    signer: doc.author,
    signerLine: `${doc.author_in_discipline === false ? `Pela ${company}` : doc.discipline}${
      doc.author_professional_id
        ? ` · Cédula profissional n.º ${doc.author_professional_id}`
        : ""
    }`,
  });
  return deliver(rowId as string, pdf);
}

/** O email do cliente só o servidor o lê (chave secreta); nunca passa pelo navegador. */
async function deliver(id: string, pdf: Uint8Array): Promise<SendState> {
  const admin = createAdminClient();
  if (!admin)
    return { ok: false, message: "O email não saiu (servidor sem chave)." };
  const mark = (status: string, err: string | null) =>
    admin.rpc("document_email_mark", {
      p_id: id,
      p_status: status,
      p_error: err as string,
    });
  const { data } = await admin.rpc("document_email_target", { p_id: id });
  const t = (data ?? {}) as { email?: string | null; first_name?: string };
  if (!t.email) {
    await mark("failed", "sem email");
    return { ok: false, message: ERRORS.doc_email_no_email };
  }
  const email = documentEmail({
    firstName: t.first_name ?? null,
    day: dateKeyOf(new Date()),
  });
  const provider = providersFromEnv().email;
  const sent = await provider.send({
    to: t.email,
    subject: email.subject,
    text: email.text,
    html: email.html,
    attachments: [
      {
        name: email.attachmentName,
        contentBase64: Buffer.from(pdf).toString("base64"),
      },
    ],
  });
  if (!sent.ok) {
    await mark("failed", sent.error);
    refresh();
    return {
      ok: false,
      message: "O email falhou. Tente outra vez mais tarde.",
    };
  }
  await mark(provider.live ? "sent" : "test", null);
  refresh();
  return {
    ok: true,
    message: provider.live
      ? "Enviado para o email da ficha do cliente."
      : "Pronto (modo de teste: o email só sai quando houver fornecedor de email).",
  };
}

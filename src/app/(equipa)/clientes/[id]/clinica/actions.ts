"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/agenda/booking";
import { parseEntry, type EntryInput } from "@/lib/clinical/forms";
import {
  DOCUMENT_KIND_LABEL,
  type AlertKind,
  type DocumentKind,
} from "@/lib/clinical/types";
import { safeFilename, sniffMime } from "@/lib/files";
import { isDateKey } from "@/lib/time/lisbon";

type Result = { ok: boolean; message: string };

const HINTS: Record<string, string> = {
  reason_required: "Indica o motivo (pelo menos 5 caracteres).",
  not_following: "Só quem acompanha o utente pode escrever na ficha.",
  not_your_discipline: "Só podes escrever registos da tua especialidade.",
  entry_locked: "Este registo já está fechado (24 h). Acrescenta uma correção.",
  episode_mismatch: "O acompanhamento não é deste utente ou especialidade.",
  appointment_mismatch: "A marcação não é deste utente.",
  entry_empty: "O registo está vazio.",
  already_closed: "Este acompanhamento já teve alta.",
  already_reviewed: "Este questionário já foi passado para a ficha.",
  not_restricted: "Esta especialidade não é reservada.",
};

function fail(error: { code?: string; hint?: string | null }): Result {
  if (error.hint && HINTS[error.hint])
    return { ok: false, message: HINTS[error.hint] };
  if (error.code === "42501")
    return { ok: false, message: "Não tens acesso a esta ficha clínica." };
  return { ok: false, message: "Não foi possível guardar." };
}

const discipline = (v: unknown) =>
  typeof v === "string" && /^[a-z_]{2,30}$/.test(v) ? v : null;

/** Abrir a ficha de quem não acompanho (motivo registado; 12 h; só leitura). */
export async function openWithReason(
  clientId: string,
  reason: string,
): Promise<Result> {
  if (!isUuid(clientId)) return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("clinical_open_with_reason", {
    p_client: clientId,
    p_reason: String(reason ?? "").slice(0, 300),
  });
  if (error) return fail(error);
  refresh();
  return { ok: true, message: "Ficha aberta (o motivo ficou registado)." };
}

export async function saveEntry(input: {
  id?: string;
  clientId: string;
  episodeId: string | null;
  disciplineId: string;
  appointmentId: string | null;
  entry: EntryInput;
}): Promise<Result> {
  if (
    !isUuid(input?.clientId) ||
    (input.id !== undefined && !isUuid(input.id)) ||
    (input.episodeId !== null && !isUuid(input.episodeId)) ||
    (input.appointmentId !== null && !isUuid(input.appointmentId)) ||
    !discipline(input.disciplineId)
  )
    return { ok: false, message: "Pedido inválido." };
  const parsed = parseEntry(input.entry);
  if (!parsed.ok) return parsed;
  const e = parsed.value;
  const supabase = await createClient();
  const { error } = await supabase.rpc("clinical_save_entry", {
    p_id: (input.id ?? null) as string,
    p_client: input.clientId,
    p_episode: input.episodeId as string,
    p_discipline: input.disciplineId,
    p_kind: e.kind,
    p_appointment: input.appointmentId as string,
    p_template_name: e.templateName as string,
    p_data: e.data,
    p_body: e.body,
    p_pain_vas: e.painVas as number,
    p_body_map: e.bodyMap,
  });
  if (error) return fail(error);
  refresh();
  return {
    ok: true,
    message: input.id ? "Registo corrigido." : "Registo guardado.",
  };
}

export async function addAddendum(
  entryId: string,
  body: string,
): Promise<Result> {
  if (!isUuid(entryId) || !String(body ?? "").trim() || body.length > 5000)
    return { ok: false, message: "Escreve a correção." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("clinical_add_addendum", {
    p_entry: entryId,
    p_body: body,
  });
  if (error) return fail(error);
  refresh();
  return { ok: true, message: "Correção acrescentada." };
}

export async function openEpisode(input: {
  clientId: string;
  disciplineId: string;
  title: string;
  team: string[];
}): Promise<Result> {
  const title = String(input?.title ?? "").trim();
  if (
    !isUuid(input?.clientId) ||
    !discipline(input.disciplineId) ||
    title.length < 2 ||
    title.length > 120 ||
    !Array.isArray(input.team) ||
    !input.team.every(isUuid)
  )
    return { ok: false, message: "Escreve o motivo do acompanhamento." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("clinical_open_episode", {
    p_client: input.clientId,
    p_discipline: input.disciplineId,
    p_title: title,
    p_team: input.team,
  });
  if (error) return fail(error);
  refresh();
  return { ok: true, message: "Acompanhamento aberto." };
}

export async function closeEpisode(
  episodeId: string,
  note: string,
): Promise<Result> {
  if (!isUuid(episodeId) || String(note ?? "").length > 2000)
    return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("clinical_close_episode", {
    p_episode: episodeId,
    p_note: note,
  });
  if (error) return fail(error);
  refresh();
  return { ok: true, message: "Alta registada." };
}

export async function addToTeam(
  episodeId: string,
  staffId: string,
): Promise<Result> {
  if (!isUuid(episodeId) || !isUuid(staffId))
    return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("clinical_add_to_team", {
    p_episode: episodeId,
    p_staff: staffId,
  });
  if (error) return fail(error);
  refresh();
  return { ok: true, message: "Colega acrescentado ao acompanhamento." };
}

export async function addAlert(
  clientId: string,
  kind: AlertKind,
  text: string,
): Promise<Result> {
  const t = String(text ?? "").trim();
  if (
    !isUuid(clientId) ||
    !["allergy", "contraindication", "other"].includes(kind) ||
    t.length < 2 ||
    t.length > 300
  )
    return { ok: false, message: "Escreve o alerta (2 a 300 caracteres)." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("clinical_add_alert", {
    p_client: clientId,
    p_kind: kind,
    p_text: t,
  });
  if (error) return fail(error);
  refresh();
  return { ok: true, message: "Alerta acrescentado." };
}

export async function resolveAlert(alertId: string): Promise<Result> {
  if (!isUuid(alertId)) return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("clinical_resolve_alert", {
    p_alert: alertId,
  });
  if (error) return fail(error);
  refresh();
  return { ok: true, message: "Alerta retirado." };
}

export async function setAuthorization(input: {
  clientId: string;
  disciplineId: string;
  staffId: string;
  allow: boolean;
}): Promise<Result> {
  if (
    !isUuid(input?.clientId) ||
    !isUuid(input.staffId) ||
    !discipline(input.disciplineId) ||
    typeof input.allow !== "boolean"
  )
    return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("clinical_authorize", {
    p_client: input.clientId,
    p_discipline: input.disciplineId,
    p_staff: input.staffId,
    p_allow: input.allow,
  });
  if (error) return fail(error);
  refresh();
  return {
    ok: true,
    message: input.allow ? "Colega autorizado." : "Autorização retirada.",
  };
}

// --- 6B: anexos, documentos, questionários -------------------------------------------
const MAX_FILE = 5 * 1024 * 1024;

export async function uploadAttachment(fd: FormData): Promise<Result> {
  const clientId = fd.get("clientId");
  const episodeId = fd.get("episodeId");
  const disciplineId = fd.get("disciplineId");
  const title = String(fd.get("title") ?? "").trim();
  const file = fd.get("file");
  if (
    typeof clientId !== "string" ||
    !isUuid(clientId) ||
    (episodeId && (typeof episodeId !== "string" || !isUuid(episodeId))) ||
    !discipline(disciplineId) ||
    !(file instanceof File)
  )
    return { ok: false, message: "Escolhe o ficheiro." };
  if (title.length < 2 || title.length > 120)
    return {
      ok: false,
      message: "Escreve um título (ex.: Ressonância lombar).",
    };
  if (file.size === 0 || file.size > MAX_FILE)
    return { ok: false, message: "O ficheiro tem de ter até 5 MB." };
  const bytes = Buffer.from(await file.arrayBuffer());
  const mime = sniffMime(bytes);
  if (!mime) return { ok: false, message: "Só PDF, JPEG ou PNG." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("clinical_attachment_add", {
    p_client: clientId,
    p_episode: (episodeId || null) as string,
    p_discipline: disciplineId as string,
    p_title: title,
    p_filename: safeFilename(file.name, "anexo"),
    p_mime: mime,
    p_content_b64: bytes.toString("base64"),
  });
  if (error) return fail(error);
  refresh();
  return { ok: true, message: "Anexo guardado." };
}

export async function createDocument(input: {
  clientId: string;
  episodeId: string | null;
  disciplineId: string;
  kind: DocumentKind;
  title: string;
  body: string;
  periodFrom: string;
  periodTo: string;
}): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  const title = String(input?.title ?? "").trim();
  const body = String(input?.body ?? "").trim();
  if (
    !isUuid(input?.clientId) ||
    (input.episodeId !== null && !isUuid(input.episodeId)) ||
    !discipline(input.disciplineId) ||
    !(input.kind in DOCUMENT_KIND_LABEL)
  )
    return { ok: false, message: "Pedido inválido." };
  if (title.length < 2 || title.length > 120)
    return { ok: false, message: "Escreve o título." };
  if (body.length < 10 || body.length > 20000)
    return { ok: false, message: "Escreve o texto do documento." };
  const from = input.periodFrom || null;
  const to = input.periodTo || null;
  if (input.kind === "unfitness") {
    if (!from || !to || !isDateKey(from) || !isDateKey(to) || to < from)
      return { ok: false, message: "Indica o período (de… até…)." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("clinical_document_create", {
    p_client: input.clientId,
    p_episode: input.episodeId as string,
    p_discipline: input.disciplineId,
    p_kind: input.kind,
    p_title: title,
    p_body: body,
    p_from: from as string,
    p_to: to as string,
  });
  if (error || !data) return { ok: false, message: fail(error ?? {}).message };
  refresh();
  return { ok: true, id: data };
}

export async function reviewQuestionnaire(
  id: string,
  episodeId: string | null,
): Promise<Result> {
  if (!isUuid(id) || (episodeId !== null && !isUuid(episodeId)))
    return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("clinical_questionnaire_review", {
    p_id: id,
    p_episode: episodeId as string,
  });
  if (error) return fail(error);
  refresh();
  return { ok: true, message: "Questionário passado para a ficha (anamnese)." };
}

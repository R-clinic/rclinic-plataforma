"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/agenda/booking";
import { parseEntry, type EntryInput } from "@/lib/clinical/forms";
import type { AlertKind } from "@/lib/clinical/types";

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

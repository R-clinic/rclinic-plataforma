"use server";

import { createClient } from "@/lib/supabase/server";
import { agendaError, type AgendaErrorKind } from "@/lib/agenda/errors";
import { STATUS_LABELS, type AppointmentStatus } from "@/lib/agenda/types";

export type ActionResult =
  | { ok: true }
  | { ok: false; kind: AgendaErrorKind | "invalid"; message: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOT_ALLOWED: ActionResult = {
  ok: false,
  kind: "forbidden",
  message: "Não tens permissão para alterar esta marcação.",
};

export async function setAppointmentStatus(
  id: string,
  status: AppointmentStatus,
): Promise<ActionResult> {
  if (!UUID.test(id) || !(status in STATUS_LABELS)) {
    return { ok: false, kind: "invalid", message: "Pedido inválido." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("appointments")
    .update({ status })
    .eq("id", id)
    .select("id");
  if (error) return { ok: false, ...agendaError(error) };
  // O RLS não devolve erro quando não deixa alterar: simplesmente não altera nada.
  if (!data?.length) return NOT_ALLOWED;
  return { ok: true };
}

export async function saveInternalNote(
  id: string,
  note: string,
): Promise<ActionResult> {
  const clean = note.trim();
  if (!UUID.test(id) || clean.length > 1000) {
    return {
      ok: false,
      kind: "invalid",
      message: "A nota pode ter no máximo 1000 caracteres.",
    };
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("appointments")
    .update({ internal_note: clean || null })
    .eq("id", id)
    .select("id");
  if (error) return { ok: false, ...agendaError(error) };
  if (!data?.length) return NOT_ALLOWED;
  return { ok: true };
}

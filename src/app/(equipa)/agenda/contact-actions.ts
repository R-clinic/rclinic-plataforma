"use server";

import { createClient } from "@/lib/supabase/server";
import { getMyPermissions } from "@/lib/auth/permissions";
import {
  isContactOutcome,
  type ContactRecord,
} from "@/lib/agenda/no-show-contacts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ContactResult = { ok: true } | { ok: false; message: string };

/** Regista «Liguei», «Mandei mensagem», «Remarcou» ou «Não atendeu». */
export async function recordNoShowContact(
  appointmentId: string,
  outcome: string,
): Promise<ContactResult> {
  if (!UUID.test(appointmentId) || !isContactOutcome(outcome))
    return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("no_show_contact_add", {
    p_appointment: appointmentId,
    p_outcome: outcome,
  });
  if (!error) return { ok: true };
  if (error.code === "42501")
    return {
      ok: false,
      message: "Não tens permissão para registar contactos.",
    };
  if (error.hint === "no_show_contact_status")
    return {
      ok: false,
      message: "Só se regista o contacto em faltas e desmarcações tardias.",
    };
  return { ok: false, message: "Não foi possível guardar. Tenta outra vez." };
}

/** Contactos já registados de uma marcação; `null` = sem permissão (não mostrar). */
export async function loadNoShowContacts(
  appointmentId: string,
): Promise<ContactRecord[] | null> {
  if (!UUID.test(appointmentId)) return null;
  const perms = await getMyPermissions();
  if (!perms.has("agenda.manage")) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("no_show_contact_state", {
    p_ids: [appointmentId],
  });
  if (error) return null;
  return (data ?? []).flatMap((r) =>
    isContactOutcome(r.outcome)
      ? [
          {
            outcome: r.outcome,
            createdAt: r.created_at,
            createdBy: r.created_by,
          },
        ]
      : [],
  );
}

/** «Ligamos-lhe» do site: «Liguei», «Marcou», «Não atendeu» ou «Descartar». */
export async function setCallbackRequest(
  id: string,
  outcome: string,
): Promise<ContactResult> {
  if (
    !UUID.test(id) ||
    !["called", "booked", "no_answer", "discarded"].includes(outcome)
  )
    return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("callback_request_set", {
    p_id: id,
    p_outcome: outcome,
  });
  if (!error) return { ok: true };
  if (error.code === "42501")
    return { ok: false, message: "Não tens permissão para tratar pedidos." };
  if (error.code === "P0002")
    return { ok: false, message: "Este pedido já foi tratado." };
  return { ok: false, message: "Não foi possível guardar. Tenta outra vez." };
}

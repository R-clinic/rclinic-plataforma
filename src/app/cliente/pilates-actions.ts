"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/agenda/booking";
import { portalErrorMessage } from "@/lib/portal/rules";

type R = { ok: boolean; message: string };
const BAD: R = { ok: false, message: "Pedido inválido." };

function msg(e: { code?: string; hint?: string | null; message?: string }) {
  // As regras do Pilates respondem já em português.
  if (e.code === "23514" && e.hint && e.message) return e.message;
  return portalErrorMessage(e);
}

export async function pilatesBookAction(
  sessionId: string,
  kind: "makeup" | "trial",
): Promise<R> {
  if (!isUuid(sessionId) || (kind !== "makeup" && kind !== "trial")) return BAD;
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_pilates_book", {
    p_session: sessionId,
    p_kind: kind,
  });
  if (error) return { ok: false, message: msg(error) };
  refresh();
  return {
    ok: true,
    message:
      kind === "trial"
        ? "Aula experimental marcada. Até lá!"
        : "Reposição marcada.",
  };
}

export async function pilatesCancelAction(
  enrollmentId: string,
  kind: "fixed" | "single" | "makeup" | "trial",
): Promise<R> {
  if (!isUuid(enrollmentId)) return BAD;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_pilates_cancel", {
    p_enrollment: enrollmentId,
  });
  if (error) return { ok: false, message: msg(error) };
  refresh();
  return {
    ok: true,
    message:
      data !== "cancelled_on_time"
        ? "Aula desmarcada. Como faltava pouco tempo, esta aula não tem reposição."
        : kind === "trial"
          ? "Aula experimental desmarcada. Pode marcar outra quando quiser."
          : kind === "makeup"
            ? "Aula desmarcada. A reposição voltou para si."
            : "Aula desmarcada. Ficaste com uma reposição para usar.",
  };
}

export async function pilatesWaitlistAction(sessionId: string): Promise<R> {
  if (!isUuid(sessionId)) return BAD;
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_pilates_waitlist_join", {
    p_session: sessionId,
  });
  if (error) return { ok: false, message: msg(error) };
  refresh();
  return {
    ok: true,
    message:
      "Ficaste na lista de espera. Se abrir vaga, aparece aqui para aceitares.",
  };
}

export async function pilatesAnswerAction(
  entryId: string,
  accept: boolean,
): Promise<R> {
  if (!isUuid(entryId)) return BAD;
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_pilates_waitlist_answer", {
    p_entry: entryId,
    p_accept: accept === true,
  });
  if (error) return { ok: false, message: msg(error) };
  refresh();
  return {
    ok: true,
    message: accept
      ? "Vaga aceite. A inscrição está feita."
      : "Saíste da lista de espera.",
  };
}

"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/agenda/booking";
import { parseDeadlines, parseWaitlistInput } from "@/lib/agenda/waitlist";

type R = { ok: boolean; message: string };

const NO_PERMISSION: R = {
  ok: false,
  message: "Não tens permissão para mudar a lista de espera.",
};

function waitlistError(e: { code?: string; hint?: string | null }): string {
  if (e.hint === "waitlist_discipline")
    return "O serviço escolhido não é desta especialidade.";
  if (e.hint === "waitlist_client") return "A marcação é de outro cliente.";
  if (e.code === "42501") return NO_PERMISSION.message;
  return "Não foi possível guardar. Tenta de novo.";
}

function row(v: ReturnType<typeof parseWaitlistInput> & { ok: true }) {
  return {
    discipline_id: v.value.disciplineId,
    service_id: v.value.serviceId,
    staff_ids: v.value.staffIds,
    urgency: v.value.urgency,
    note: v.value.note,
    remind_on: v.value.remindOn,
  };
}

export async function addWaitlistEntry(
  raw: Record<string, unknown>,
): Promise<R> {
  const p = parseWaitlistInput(raw);
  if (!p.ok) return p;
  const supabase = await createClient();
  // Já está à espera da mesma especialidade? Não se duplica: atualiza-se.
  const { data: dup } = await supabase
    .from("booking_waitlist")
    .select("id, discipline_id")
    .eq("client_id", p.value.clientId)
    .eq("status", "open");
  const disc =
    p.value.disciplineId ??
    (
      await supabase
        .from("services")
        .select("discipline_id")
        .eq("id", p.value.serviceId!)
        .maybeSingle()
    ).data?.discipline_id;
  if (dup?.some((d) => d.discipline_id === disc))
    return {
      ok: false,
      message:
        "Este cliente já está na lista de espera para esta especialidade. Edita a entrada que já existe.",
    };
  const { error } = await supabase
    .from("booking_waitlist")
    .insert({ client_id: p.value.clientId, ...row(p) });
  if (error) return { ok: false, message: waitlistError(error) };
  refresh();
  return { ok: true, message: "Ficou na lista de espera." };
}

export async function updateWaitlistEntry(
  id: string,
  raw: Record<string, unknown>,
): Promise<R> {
  if (!isUuid(id)) return { ok: false, message: "Pedido inválido." };
  const p = parseWaitlistInput(raw, { requireClient: false });
  if (!p.ok) return p;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("booking_waitlist")
    .update(row(p))
    .eq("id", id)
    .eq("status", "open")
    .select("id");
  if (error) return { ok: false, message: waitlistError(error) };
  if (!data?.length) return NO_PERMISSION;
  refresh();
  return { ok: true, message: "Guardado." };
}

export async function removeWaitlistEntry(
  id: string,
  reason: string,
): Promise<R> {
  const why = (reason ?? "").trim();
  if (!isUuid(id)) return { ok: false, message: "Pedido inválido." };
  if (!why || why.length > 200)
    return { ok: false, message: "Escreve o motivo (até 200 caracteres)." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("booking_waitlist")
    .update({ status: "removed", close_reason: why })
    .eq("id", id)
    .eq("status", "open")
    .select("id");
  if (error) return { ok: false, message: waitlistError(error) };
  if (!data?.length) return NO_PERMISSION;
  refresh();
  return { ok: true, message: "Saiu da lista de espera." };
}

export async function reopenWaitlistEntry(id: string): Promise<R> {
  if (!isUuid(id)) return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("booking_waitlist")
    .update({ status: "open" })
    .eq("id", id)
    .neq("status", "open")
    .select("id");
  if (error) return { ok: false, message: waitlistError(error) };
  if (!data?.length) return NO_PERMISSION;
  refresh();
  return { ok: true, message: "Voltou para a lista de espera." };
}

/** Prazos por urgência (Definições → Lista de espera; `catalog.manage`). */
export async function saveWaitlistDeadlines(
  raw: Record<string, unknown>,
): Promise<R> {
  const p = parseDeadlines(raw);
  if (!p.ok) return p;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("booking_waitlist_settings")
    .update({
      very_urgent_days: p.value.very_urgent!,
      urgent_days: p.value.urgent!,
      normal_days: p.value.normal!,
      low_days: p.value.low,
    })
    .eq("id", true)
    .select("id");
  if (error) return { ok: false, message: "Não foi possível guardar." };
  if (!data?.length)
    return { ok: false, message: "Não tens permissão para isto." };
  refresh();
  return { ok: true, message: "Prazos guardados." };
}

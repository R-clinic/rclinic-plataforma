"use server";

import { headers } from "next/headers";
import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/agenda/booking";
import { clientIp } from "@/lib/hr/presence";
import { fromLocal } from "@/lib/time/lisbon";
import { CLOCK_LABELS, type ClockKind } from "@/lib/hr/time";
import { LEAVE_LABELS, parseLeave, type LeaveKind } from "@/lib/hr/leave";
import { parseHrSettings, type HrSettingsInput } from "@/lib/settings/hr";

type R = { ok: boolean; message: string };
const NO = "Não tens permissão para gerir o RH.";

function msg(
  error: { code?: string; hint?: string | null; message?: string } | null,
  fallback: string,
) {
  if (!error) return fallback;
  if (error.code === "42501") return NO;
  if (error.code === "23P01")
    return "Já existe outra ausência nesses dias para esta pessoa.";
  if (error.code === "23514" && error.hint && error.message)
    return error.message;
  return fallback;
}

// --- Definições ----------------------------------------------------------------
export async function saveHrSettings(input: HrSettingsInput): Promise<R> {
  const parsed = parseHrSettings({
    requireLocation: input?.requireLocation === true,
    lat: String(input?.lat ?? ""),
    lng: String(input?.lng ?? ""),
    radius: String(input?.radius ?? ""),
    requireNetwork: input?.requireNetwork === true,
    ips: String(input?.ips ?? ""),
    annualLeaveDays: String(input?.annualLeaveDays ?? ""),
  });
  if (!parsed.ok) return parsed;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("hr_settings")
    .update(parsed.row)
    .eq("id", true)
    .select("id");
  if (error)
    return { ok: false, message: msg(error, "Não foi possível guardar.") };
  if (!data?.length) return { ok: false, message: NO };
  refresh();
  return { ok: true, message: "Guardado." };
}

/** Endereço de internet deste aparelho (para juntar a rede da clínica). */
export async function currentNetworkAction(): Promise<string | null> {
  return clientIp(await headers());
}

// --- Ponto: correções ------------------------------------------------------------
export async function addManualClock(input: {
  staffId: string;
  kind: ClockKind;
  at: string;
  reason: string;
}): Promise<R> {
  // "AAAA-MM-DDTHH:MM" escrito no ecrã = hora de Lisboa.
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(String(input?.at ?? ""));
  if (!isUuid(input?.staffId) || !(input?.kind in CLOCK_LABELS) || !m)
    return { ok: false, message: "Pedido inválido." };
  const at = fromLocal(m[1], m[2]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("clock_add_manual", {
    p_staff: input.staffId,
    p_kind: input.kind,
    p_at: at.toISOString(),
    p_reason: String(input.reason ?? ""),
  });
  if (error)
    return { ok: false, message: msg(error, "Não foi possível registar.") };
  refresh();
  return { ok: true, message: "Registo acrescentado." };
}

export async function voidClock(id: string, reason: string): Promise<R> {
  if (!isUuid(id)) return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("clock_void", {
    p_event: id,
    p_reason: String(reason ?? ""),
  });
  if (error)
    return { ok: false, message: msg(error, "Não foi possível anular.") };
  refresh();
  return {
    ok: true,
    message: "Registo anulado (continua guardado no histórico).",
  };
}

export async function resetPin(staffId: string): Promise<R> {
  if (!isUuid(staffId)) return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("reset_staff_pin", { p_staff: staffId });
  if (error)
    return { ok: false, message: msg(error, "Não foi possível apagar o PIN.") };
  refresh();
  return { ok: true, message: "PIN apagado: a pessoa tem de definir um novo." };
}

// --- Férias, faltas e baixas -------------------------------------------------------
export async function decideLeave(
  id: string,
  approve: boolean,
  note: string,
): Promise<R> {
  if (!isUuid(id)) return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("leave_decide", {
    p_id: id,
    p_approve: approve === true,
    p_note: String(note ?? "").slice(0, 300),
  });
  if (error)
    return {
      ok: false,
      message: msg(error, "Não foi possível guardar a decisão."),
    };
  refresh();
  return {
    ok: true,
    message: approve ? "Aprovado: já está na agenda." : "Recusado.",
  };
}

export async function registerLeave(input: {
  staffId: string;
  kind: string;
  from: string;
  to: string;
  note: string;
}): Promise<R & { id?: string }> {
  if (!isUuid(input?.staffId))
    return { ok: false, message: "Escolhe a pessoa." };
  const parsed = parseLeave(
    {
      kind: String(input.kind),
      from: String(input.from),
      to: String(input.to),
      note: String(input.note ?? ""),
    },
    Object.keys(LEAVE_LABELS) as LeaveKind[],
  );
  if (!parsed.ok) return parsed;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("leave_register", {
    p_staff: input.staffId,
    p_kind: parsed.kind,
    p_from: parsed.from,
    p_to: parsed.to,
    p_note: parsed.note as string,
  });
  if (error)
    return { ok: false, message: msg(error, "Não foi possível registar.") };
  refresh();
  return {
    ok: true,
    message: `${LEAVE_LABELS[parsed.kind]} registada: já está na agenda.`,
    id: data,
  };
}

export async function cancelLeave(id: string): Promise<R> {
  if (!isUuid(id)) return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("leave_cancel", { p_id: id });
  if (error)
    return { ok: false, message: msg(error, "Não foi possível cancelar.") };
  refresh();
  return { ok: true, message: "Cancelado: a ausência saiu da agenda." };
}

export type Affected = {
  id: string;
  startsAt: string;
  client: string;
  phone: string | null;
  service: string;
};

export async function affectedAppointments(id: string): Promise<Affected[]> {
  if (!isUuid(id)) return [];
  const supabase = await createClient();
  const { data } = await supabase.rpc("leave_affected_appointments", {
    p_id: id,
  });
  return (data ?? []).map((a) => ({
    id: a.id,
    startsAt: a.starts_at,
    client: a.client_name,
    phone: a.client_phone,
    service: a.service_name,
  }));
}

// --- Comprovativos (só quem tem hr.sensitive) -----------------------------------------
const MAX = 5 * 1024 * 1024;
const MIMES = new Set(["application/pdf", "image/jpeg", "image/png"]);

export async function uploadLeaveDocument(fd: FormData): Promise<R> {
  const leaveId = fd.get("leaveId");
  const file = fd.get("file");
  if (
    typeof leaveId !== "string" ||
    !isUuid(leaveId) ||
    !(file instanceof File)
  )
    return { ok: false, message: "Escolhe o ficheiro." };
  if (!MIMES.has(file.type))
    return { ok: false, message: "Só PDF, JPEG ou PNG." };
  if (file.size === 0 || file.size > MAX)
    return { ok: false, message: "O ficheiro tem de ter até 5 MB." };
  const bytes = Buffer.from(await file.arrayBuffer());
  const supabase = await createClient();
  const { error } = await supabase.from("leave_documents").insert({
    leave_id: leaveId,
    filename:
      file.name.replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 120) ||
      "comprovativo",
    mime: file.type,
    size_bytes: file.size,
    content: `\\x${bytes.toString("hex")}`,
  });
  if (error)
    return {
      ok: false,
      message: msg(error, "Não foi possível guardar o comprovativo."),
    };
  refresh();
  return { ok: true, message: "Comprovativo guardado." };
}

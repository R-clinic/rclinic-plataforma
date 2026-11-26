"use server";

import { headers } from "next/headers";
import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStaffSession } from "@/lib/auth/staff";
import { isUuid } from "@/lib/agenda/booking";
import { clientIp, insideClinic, onClinicNetwork } from "@/lib/hr/presence";
import { CLOCK_LABELS, type ClockKind } from "@/lib/hr/time";
import { parseLeave, SELF_KINDS } from "@/lib/hr/leave";

const HINTS = new Set([
  "no_pin",
  "pin_locked",
  "staff_inactive",
  "network_required",
  "location_required",
  "too_soon",
  "bad_sequence",
  "pin_invalid",
]);

function hrMessage(error: { hint?: string | null; message?: string } | null) {
  return error?.hint && HINTS.has(error.hint) && error.message
    ? error.message
    : "Não foi possível registar. Tenta outra vez.";
}

/** Picar o ponto (quiosque da clínica ou o próprio). A rede e a localização verificam-se aqui. */
export async function punchAction(input: {
  staffId: string;
  pin: string;
  kind: ClockKind;
  mode: "kiosk" | "self";
  position: { lat: number; lng: number; accuracy?: number } | null;
}): Promise<{ ok: boolean; message: string }> {
  const session = await getStaffSession();
  if (session.state !== "ok")
    return { ok: false, message: "Entra primeiro na plataforma." };
  const { staffId, pin, kind, mode, position } = input ?? {};
  if (!isUuid(staffId) || typeof pin !== "string" || !(kind in CLOCK_LABELS))
    return { ok: false, message: "Pedido inválido." };
  if (mode === "self" && staffId !== session.staff.id)
    return {
      ok: false,
      message: "No teu telemóvel só podes picar o teu ponto.",
    };

  const supabase = await createClient();
  const { data: settings } = await supabase
    .from("hr_settings")
    .select("clinic_lat, clinic_lng, radius_m, allowed_ips")
    .single();
  const pos =
    position &&
    Number.isFinite(position.lat) &&
    Number.isFinite(position.lng) &&
    Math.abs(position.lat) <= 90 &&
    Math.abs(position.lng) <= 180
      ? {
          lat: position.lat,
          lng: position.lng,
          accuracy: Number.isFinite(position.accuracy)
            ? position.accuracy
            : undefined,
        }
      : null;
  const locationOk = settings
    ? insideClinic(pos, {
        lat: settings.clinic_lat,
        lng: settings.clinic_lng,
        radius: settings.radius_m,
      })
    : null;
  const networkOk = settings
    ? onClinicNetwork(clientIp(await headers()), settings.allowed_ips)
    : null;

  const admin = createAdminClient();
  if (!admin)
    return {
      ok: false,
      message: "O servidor não tem a chave secreta configurada.",
    };
  const { data, error } = await admin.rpc("clock_punch", {
    p_staff: staffId,
    p_pin: pin,
    p_kind: kind,
    p_source: mode === "self" ? "self" : "kiosk",
    // A função aceita null ("não verificado"); o tipo gerado não o diz.
    p_location_ok: locationOk as boolean,
    p_network_ok: networkOk as boolean,
  });
  if (error) return { ok: false, message: hrMessage(error) };
  if (!data) return { ok: false, message: "PIN errado." };
  refresh();
  const time = new Intl.DateTimeFormat("pt-PT", {
    timeZone: "Europe/Lisbon",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(data));
  return { ok: true, message: `${CLOCK_LABELS[kind]} registada às ${time}.` };
}

export async function setMyPinAction(
  pin: string,
  confirm: string,
): Promise<{ ok: boolean; message: string }> {
  if (pin !== confirm)
    return { ok: false, message: "Os dois PIN não são iguais." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_my_pin", { p_pin: String(pin) });
  if (error) return { ok: false, message: hrMessage(error) };
  refresh();
  return { ok: true, message: "PIN guardado." };
}

// ---------------------------------------------------------------------------
// As minhas férias e ausências
// ---------------------------------------------------------------------------
export async function requestLeaveAction(input: {
  kind: string;
  from: string;
  to: string;
  note: string;
}): Promise<{ ok: boolean; message: string }> {
  const session = await getStaffSession();
  if (session.state !== "ok")
    return { ok: false, message: "Entra primeiro na plataforma." };
  const parsed = parseLeave(
    {
      kind: String(input?.kind ?? ""),
      from: String(input?.from ?? ""),
      to: String(input?.to ?? ""),
      note: String(input?.note ?? ""),
    },
    SELF_KINDS,
  );
  if (!parsed.ok) return parsed;
  const supabase = await createClient();
  const { error } = await supabase.from("leave_requests").insert({
    staff_id: session.staff.id,
    kind: parsed.kind,
    starts_on: parsed.from,
    ends_on: parsed.to,
    note: parsed.note,
  });
  if (error) return { ok: false, message: "Não foi possível enviar o pedido." };
  refresh();
  return { ok: true, message: "Pedido enviado. Fica à espera de aprovação." };
}

export async function cancelLeaveAction(
  id: string,
): Promise<{ ok: boolean; message: string }> {
  if (!isUuid(id)) return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("leave_cancel", { p_id: id });
  if (error) return { ok: false, message: "Não foi possível cancelar." };
  refresh();
  return { ok: true, message: "Pedido cancelado." };
}

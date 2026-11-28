"use server";

import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/agenda/booking";
import { isDateKey } from "@/lib/time/lisbon";

/** Simulador: as horas que o portal mostraria (só quem gere o catálogo; não marca nada). */
export async function previewSlotsAction(
  serviceId: string,
  staffId: string | null,
  day: string,
): Promise<{ ok: true; slots: string[] } | { ok: false; message: string }> {
  if (
    !isUuid(serviceId) ||
    (staffId !== null && !isUuid(staffId)) ||
    !isDateKey(day)
  )
    return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_preview_slots", {
    p_service: serviceId,
    // A função aceita null ("qualquer um"); o tipo gerado não o diz.
    p_staff: staffId as string,
    p_day: day,
  });
  if (error) return { ok: false, message: "Não foi possível ver as horas." };
  return { ok: true, slots: (data ?? []).map((r) => r.starts_at) };
}

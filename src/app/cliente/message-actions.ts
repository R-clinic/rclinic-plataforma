"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { ConsentPurpose } from "@/lib/messages/labels";

const ALLOWED: ConsentPurpose[] = [
  "reminders",
  "marketing_sms",
  "marketing_email",
  "surveys",
];

/** Área de cliente → Preferências: o próprio cliente escolhe o que quer receber. */
export async function setMyMessagePref(
  purpose: ConsentPurpose,
  granted: boolean,
): Promise<{ ok: boolean; message: string }> {
  if (!ALLOWED.includes(purpose))
    return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_set_message_pref", {
    p_purpose: purpose,
    p_granted: granted === true,
  });
  if (error)
    return { ok: false, message: "Não foi possível guardar. Tente de novo." };
  refresh();
  return { ok: true, message: "Guardado." };
}

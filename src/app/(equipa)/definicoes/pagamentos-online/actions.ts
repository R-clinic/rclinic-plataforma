"use server";

import { refresh } from "next/cache";
import {
  parseOnlineSettings,
  type OnlineSettingsForm,
} from "@/lib/payments/rules";
import { createClient } from "@/lib/supabase/server";

type R = { ok: boolean; message: string };

/** Guardar Definições → Pagamentos online (só quem tem `billing.manage`; o RLS decide). */
export async function saveOnlineSettings(form: OnlineSettingsForm): Promise<R> {
  const parsed = parseOnlineSettings(form);
  if (!parsed.ok) return parsed;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("online_payment_settings")
    .update(parsed.value)
    .eq("id", true)
    .select("id");
  if (error) return { ok: false, message: "Não foi possível guardar." };
  if (!data?.length)
    return { ok: false, message: "Não tens permissão para isto." };
  refresh();
  return { ok: true, message: "Pagamentos online guardados." };
}

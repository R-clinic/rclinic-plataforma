"use server";

import { refresh } from "next/cache";
import {
  type InvoicingForm,
  parseInvoicingForm,
} from "@/lib/billing/invoicing-settings";
import { createClient } from "@/lib/supabase/server";

type R = { ok: boolean; message: string };

/** Guardar as definições da faturação no Moloni (só quem tem `billing.manage`; o RLS decide). */
export async function saveInvoicingSettings(form: InvoicingForm): Promise<R> {
  const parsed = parseInvoicingForm(form);
  if (!parsed.ok) return parsed;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invoicing_settings")
    .update(parsed.row)
    .eq("id", true)
    .select("id");
  if (error) return { ok: false, message: "Não foi possível guardar." };
  if (!data?.length)
    return { ok: false, message: "Não tens permissão para isto." };
  refresh();
  return { ok: true, message: "Definições da faturação guardadas." };
}

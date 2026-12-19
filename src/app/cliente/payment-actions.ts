"use server";

import { refresh } from "next/cache";
import { isUuid } from "@/lib/agenda/booking";
import { confirmOnlinePayment, startOnlinePayment } from "@/lib/payments/flow";
import { paymentProviderFromEnv } from "@/lib/payments/providers";
import {
  mbwayPhone,
  parseOnlinePayment,
  type OnlineMethod,
} from "@/lib/payments/rules";
import { createClient } from "@/lib/supabase/server";

type R = { ok: true; id: string } | { ok: false; message: string };
const KEY =
  /^(m:[0-9a-f-]{36}:\d{4}-\d{2}-\d{2}|p:[0-9a-f-]{36}|a:[0-9a-f-]{36})$/;

/** Área de cliente: pagar as linhas escolhidas por MB WAY ou referência Multibanco. */
export async function startPortalPaymentAction(
  keys: string[],
  method: OnlineMethod,
  phoneRaw: string,
): Promise<R> {
  if (
    !Array.isArray(keys) ||
    keys.length === 0 ||
    keys.length > 30 ||
    !keys.every((k) => KEY.test(k)) ||
    (method !== "mbway" && method !== "mb_reference")
  )
    return { ok: false, message: "Escolha o que quer pagar." };
  const phone = method === "mbway" ? mbwayPhone(phoneRaw ?? "") : null;
  if (method === "mbway" && !phone)
    return {
      ok: false,
      message: "Escreva o número de telemóvel do MB WAY (9 algarismos).",
    };
  const supabase = await createClient();
  const r = await startOnlinePayment(
    (provider) =>
      supabase.rpc("portal_payment_start", {
        p_keys: keys,
        p_method: method,
        p_provider: provider,
      }),
    method,
    phone,
  );
  if (r.ok) refresh();
  return r;
}

/**
 * Modo de teste (sem empresa de pagamentos): simula a confirmação, só para um
 * pagamento do próprio cliente. Com uma empresa ligada não faz nada.
 */
export async function simulatePortalPaymentAction(
  id: string,
): Promise<{ ok: boolean; message: string }> {
  if (!isUuid(id) || paymentProviderFromEnv().live)
    return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { data } = await supabase.rpc("portal_online_payment", { p_id: id });
  const p = parseOnlinePayment(data);
  if (!p || p.status !== "pending")
    return { ok: false, message: "Este pagamento já não está à espera." };
  const r = await confirmOnlinePayment(id, null);
  if (!r.ok) return { ok: false, message: "Não foi possível simular." };
  refresh();
  return { ok: true, message: "Pagamento de teste registado." };
}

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
import { createPublicClient } from "@/lib/supabase/public";

const CODE = /^[0-9a-f]{36}$/;

/** Link do pedido de pagamento (/pagar/<código>): paga-se tudo, sem precisar de entrar. */
export async function startRequestPaymentAction(
  code: string,
  _keys: string[],
  method: OnlineMethod,
  phoneRaw: string,
): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  if (!CODE.test(code) || (method !== "mbway" && method !== "mb_reference"))
    return { ok: false, message: "Link inválido." };
  const phone = method === "mbway" ? mbwayPhone(phoneRaw ?? "") : null;
  if (method === "mbway" && !phone)
    return {
      ok: false,
      message: "Escreva o número de telemóvel do MB WAY (9 algarismos).",
    };
  const db = createPublicClient();
  const r = await startOnlinePayment(
    (provider) =>
      db.rpc("payment_request_start", {
        p_code: code,
        p_method: method,
        p_provider: provider,
      }),
    method,
    phone,
  );
  if (r.ok) refresh();
  return r;
}

/** Modo de teste: simula o pagamento de um pedido (só deste link). */
export async function simulateRequestPaymentAction(
  code: string,
  id: string,
): Promise<{ ok: boolean; message: string }> {
  if (!CODE.test(code) || !isUuid(id) || paymentProviderFromEnv().live)
    return { ok: false, message: "Pedido inválido." };
  const { data } = await createPublicClient().rpc("payment_request_payment", {
    p_code: code,
    p_id: id,
  });
  const p = parseOnlinePayment(data);
  if (!p || p.status !== "pending")
    return { ok: false, message: "Este pagamento já não está à espera." };
  const r = await confirmOnlinePayment(id, null);
  if (!r.ok) return { ok: false, message: "Não foi possível simular." };
  refresh();
  return { ok: true, message: "Pagamento de teste registado." };
}

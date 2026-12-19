"use server";

import { refresh } from "next/cache";
import { isUuid } from "@/lib/agenda/booking";
import { providersFromEnv } from "@/lib/messages/providers";
import { paymentRequestEmail } from "@/lib/payments/email";
import { onlineError } from "@/lib/payments/rules";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

type R = { ok: boolean; message: string };
const BAD: R = { ok: false, message: "Pedido inválido." };
const KEY =
  /^(m:[0-9a-f-]{36}:\d{4}-\d{2}-\d{2}|p:[0-9a-f-]{36}|a:[0-9a-f-]{36})$/;

/**
 * Ficha do cliente → «Pedir pagamento por email»: a BD cria o pedido (só payments.manage)
 * e o servidor envia o email com o link /pagar/<código> (o código nunca passa pelo navegador).
 */
export async function createPaymentRequestAction(
  clientId: string,
  keys: string[],
): Promise<R> {
  if (
    !isUuid(clientId) ||
    !Array.isArray(keys) ||
    keys.length === 0 ||
    keys.length > 30 ||
    !keys.every((k) => KEY.test(k))
  )
    return { ok: false, message: "Escolhe o que pedir." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("payment_request_create", {
    p_client: clientId,
    p_keys: keys,
  });
  if (error || !data)
    return {
      ok: false,
      message: onlineError(error, "Não foi possível criar o pedido."),
    };
  const id = (data as { id: string }).id;
  const message = await sendRequestEmail(id);
  refresh();
  return { ok: true, message };
}

async function sendRequestEmail(id: string): Promise<string> {
  const admin = createAdminClient();
  if (!admin)
    return "Pedido criado, mas o email não saiu (servidor sem chave).";
  const { data } = await admin.rpc("payment_request_for_email", { p_id: id });
  const r = (data ?? {}) as {
    code?: string;
    amount_cents?: number;
    expires_at?: string;
    email?: string | null;
    first_name?: string | null;
  };
  const mark = (status: string, err: string | null) =>
    admin.rpc("payment_request_mark_email", {
      p_id: id,
      p_status: status,
      p_error: err as string,
    });
  if (!r.code || !r.email) {
    await mark("no_email", null);
    return "Pedido criado. O cliente não tem email na ficha: o link não foi enviado.";
  }
  const email = paymentRequestEmail({
    firstName: r.first_name ?? null,
    amountCents: r.amount_cents ?? 0,
    expiresAt: r.expires_at ?? "",
    url: `${siteUrl().replace(/\/$/, "")}/pagar/${r.code}`,
  });
  const provider = providersFromEnv().email;
  const sent = await provider.send({ to: r.email, ...email });
  if (!sent.ok) {
    await mark("failed", sent.error);
    return "Pedido criado, mas o email falhou. Tenta outra vez mais tarde.";
  }
  await mark(provider.live ? "sent" : "test", null);
  return provider.live
    ? "Pedido enviado por email ao cliente."
    : "Pedido criado (modo de teste: o email não sai enquanto não houver fornecedor de email).";
}

export async function cancelPaymentRequestAction(
  id: string,
  reason: string,
): Promise<R> {
  if (!isUuid(id)) return BAD;
  const supabase = await createClient();
  const { error } = await supabase.rpc("payment_request_cancel", {
    p_id: id,
    p_reason: reason ?? "",
  });
  if (error)
    return {
      ok: false,
      message: onlineError(error, "Não foi possível anular."),
    };
  refresh();
  return { ok: true, message: "Pedido anulado: o link deixa de servir." };
}

/** Caixa → Pagamentos online: «Já revi» um pagamento feito a mais. */
export async function onlineReviewedAction(id: string): Promise<R> {
  if (!isUuid(id)) return BAD;
  const supabase = await createClient();
  const { error } = await supabase.rpc("online_payment_reviewed", { p_id: id });
  if (error) return { ok: false, message: onlineError(error) };
  refresh();
  return { ok: true, message: "Marcado como revisto." };
}

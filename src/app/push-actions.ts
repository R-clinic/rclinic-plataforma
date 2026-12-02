"use server";

import { createClient } from "@/lib/supabase/server";
import { dispatchMessages } from "@/lib/messages/dispatch";

type Result = { ok: boolean; message: string };

const ok = (s: unknown, max: number, min = 1) =>
  typeof s === "string" && s.length >= min && s.length <= max;

/** Liga as notificações neste aparelho (equipa ou cliente com sessão). */
export async function pushSubscribeAction(sub: {
  endpoint: string;
  p256dh: string;
  auth: string;
  device: string;
}): Promise<Result> {
  if (
    !ok(sub?.endpoint, 1000) ||
    !String(sub.endpoint).startsWith("https://") ||
    !ok(sub?.p256dh, 200, 20) ||
    !ok(sub?.auth, 100, 8)
  )
    return { ok: false, message: "Este aparelho não aceitou as notificações." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("push_subscribe", {
    p_endpoint: sub.endpoint,
    p_p256dh: sub.p256dh,
    p_auth: sub.auth,
    p_device: String(sub.device ?? "").slice(0, 120),
  });
  if (error)
    return { ok: false, message: "Não foi possível ligar. Tenta de novo." };
  return { ok: true, message: "Notificações ligadas neste aparelho." };
}

export async function pushUnsubscribeAction(endpoint: string): Promise<Result> {
  if (!ok(endpoint, 1000)) return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("push_unsubscribe", {
    p_endpoint: endpoint,
  });
  if (error)
    return { ok: false, message: "Não foi possível desligar. Tenta de novo." };
  return { ok: true, message: "Notificações desligadas neste aparelho." };
}

/** Notificação de teste para o próprio (no máximo uma por minuto). */
export async function pushTestAction(): Promise<Result> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("push_send_test");
  if (error) return { ok: false, message: "Não foi possível enviar." };
  if (!data)
    return {
      ok: false,
      message: "Espera um minuto antes de pedir outro teste.",
    };
  await dispatchMessages(20).catch(() => null);
  return {
    ok: true,
    message: "Enviada. Deve aparecer daqui a uns segundos.",
  };
}

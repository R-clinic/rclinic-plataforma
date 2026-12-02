"use server";

import { createPublicClient } from "@/lib/supabase/public";

const CODE = /^[0-9a-f]{16}$/;

/** "Deixar de receber" (link no email/SMS de uma campanha). Não precisa de sessão. */
export async function unsubscribeAction(
  code: string,
): Promise<{ ok: boolean; message: string }> {
  if (!CODE.test(code)) return { ok: false, message: "Link inválido." };
  const { data, error } = await createPublicClient().rpc(
    "messages_unsubscribe",
    { p_code: code },
  );
  if (error || !data)
    return {
      ok: false,
      message:
        "Link inválido ou expirado. Peça na receção para deixar de receber.",
    };
  return {
    ok: true,
    message: "Pronto: não volta a receber estas mensagens.",
  };
}

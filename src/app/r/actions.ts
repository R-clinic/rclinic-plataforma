"use server";

import {
  REPLY_CODE,
  type ReplyState,
  parseReplyState,
} from "@/lib/messages/reply";
import { createPublicClient } from "@/lib/supabase/public";

/** Resposta ao lembrete (sem sessão). A BD decide tudo; aqui só se valida o formato. */
export async function reminderReplyAction(
  code: string,
  action: "confirm" | "cancel",
): Promise<ReplyState> {
  if (!REPLY_CODE.test(code) || (action !== "confirm" && action !== "cancel"))
    return "invalid";
  const { data, error } = await createPublicClient().rpc("reminder_reply", {
    p_code: code,
    p_action: action,
  });
  if (error) return "invalid";
  return parseReplyState(data);
}

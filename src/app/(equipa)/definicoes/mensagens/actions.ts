"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { dispatchMessages, type DispatchResult } from "@/lib/messages/dispatch";
import {
  type ConsentPurpose,
  type ConsentSource,
  parseMessageSettings,
  PURPOSES,
  type MessageSettingsInput,
} from "@/lib/messages/labels";
import { normalizePhone } from "@/lib/phone";
import { isUuid } from "@/lib/agenda/booking";

type Result = { ok: boolean; message: string };
const NO_PERMISSION = "Não tens permissão para mudar as mensagens.";

function summary(r: DispatchResult | null) {
  if (!r) return "O envio não está configurado no servidor.";
  const parts = [
    r.sent ? `${r.sent} enviada${r.sent === 1 ? "" : "s"}` : null,
    r.test ? `${r.test} em modo de teste (não saíram)` : null,
    r.failed ? `${r.failed} com falha (volta a tentar)` : null,
    r.skipped ? `${r.skipped} não enviada${r.skipped === 1 ? "" : "s"}` : null,
  ].filter(Boolean);
  return parts.length
    ? parts.join(", ") + "."
    : "Não havia mensagens para enviar.";
}

export async function saveMessageSettings(
  input: MessageSettingsInput,
): Promise<Result> {
  const parsed = parseMessageSettings({
    remindersEnabled: input?.remindersEnabled === true,
    daysBefore: String(input?.daysBefore ?? ""),
    sendTime: String(input?.sendTime ?? ""),
    reminderSms: input?.reminderSms === true,
    reminderEmail: input?.reminderEmail === true,
    reminderPilates: input?.reminderPilates === true,
    waitlistSms: input?.waitlistSms === true,
    waitlistEmail: input?.waitlistEmail === true,
    smsSender: String(input?.smsSender ?? ""),
    noticeEmail: input?.noticeEmail === true,
    pushClients: input?.pushClients === true,
    pushStaff: input?.pushStaff === true,
    skipDisciplines: input?.skipDisciplines ?? [],
    skipStaff: input?.skipStaff ?? [],
    surveyEnabled: input?.surveyEnabled === true,
    surveyAfterFirst: input?.surveyAfterFirst === true,
    surveyIdleDays: String(input?.surveyIdleDays ?? ""),
    winbackEnabled: input?.winbackEnabled === true,
    winbackMonths: String(input?.winbackMonths ?? ""),
    overdueEnabled: input?.overdueEnabled === true,
    overdueDays: String(input?.overdueDays ?? ""),
  });
  if (!parsed.ok) return parsed;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("message_settings")
    .update(parsed.row)
    .eq("id", true)
    .select("id");
  if (error) return { ok: false, message: "Não foi possível guardar." };
  if (!data?.length) return { ok: false, message: NO_PERMISSION };
  refresh();
  return { ok: true, message: "Guardado." };
}

/** "Enviar agora": prepara os lembretes que já devem sair e envia a fila. */
export async function sendMessagesNow(): Promise<Result> {
  const supabase = await createClient();
  const { data: queued, error } = await supabase.rpc("messages_enqueue_now");
  if (error)
    return {
      ok: false,
      message:
        error.code === "42501" ? NO_PERMISSION : "Não foi possível preparar.",
    };
  const r = await dispatchMessages(200);
  refresh();
  return {
    ok: true,
    message: `${queued ? `${queued} lembrete${queued === 1 ? "" : "s"} preparado${queued === 1 ? "" : "s"}. ` : ""}${summary(r)}`,
  };
}

export async function sendTestMessage(
  channel: "sms" | "email",
  to: string,
): Promise<Result> {
  const target =
    channel === "sms"
      ? normalizePhone(String(to ?? ""))
      : String(to ?? "").trim();
  if (!target)
    return {
      ok: false,
      message: channel === "sms" ? "Telemóvel inválido." : "Email inválido.",
    };
  const supabase = await createClient();
  const { error } = await supabase.rpc("messages_send_test", {
    p_channel: channel,
    p_to: target,
  });
  if (error)
    return {
      ok: false,
      message:
        error.code === "42501"
          ? NO_PERMISSION
          : channel === "sms"
            ? "Telemóvel inválido."
            : "Email inválido.",
    };
  const r = await dispatchMessages(10);
  refresh();
  return { ok: true, message: `Mensagem de teste: ${summary(r)}` };
}

/** Ficha do cliente → Comunicações: regista uma escolha do cliente (nova linha). */
export async function setClientConsent(input: {
  clientId: string;
  purpose: ConsentPurpose;
  granted: boolean;
  source: ConsentSource;
  note?: string;
}): Promise<Result> {
  if (!isUuid(input?.clientId) || !PURPOSES.includes(input?.purpose))
    return { ok: false, message: "Pedido inválido." };
  const source: ConsentSource =
    input.source === "paper" ? "paper" : "reception";
  const note =
    String(input.note ?? "")
      .trim()
      .slice(0, 200) || null;
  const supabase = await createClient();
  const { error } = await supabase.from("client_consents").insert({
    client_id: input.clientId,
    purpose: input.purpose,
    granted: input.granted === true,
    source,
    note,
  });
  if (error)
    return {
      ok: false,
      message:
        error.code === "42501"
          ? "Não tens permissão para editar a ficha."
          : "Não foi possível guardar.",
    };
  refresh();
  return { ok: true, message: "Registado." };
}

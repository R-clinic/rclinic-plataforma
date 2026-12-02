"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/supabase/env";
import { dispatchMessages } from "@/lib/messages/dispatch";
import { parseCampaign, type CampaignInput } from "@/lib/messages/campaigns";

type Result = { ok: boolean; message: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Guarda um rascunho (novo ou já existente). Enviar é outro passo, com confirmação. */
export async function saveCampaign(
  input: CampaignInput,
  id: string | null,
): Promise<Result & { id?: string }> {
  const parsed = parseCampaign(input, siteUrl());
  if (!parsed.ok) return { ok: false, message: parsed.message };
  const supabase = await createClient();
  if (id) {
    if (!UUID.test(id)) return { ok: false, message: "Pedido inválido." };
    const { data, error } = await supabase
      .from("campaigns")
      .update(parsed.row)
      .eq("id", id)
      .select("id");
    if (error || !data?.length)
      return {
        ok: false,
        message: "Não foi possível guardar (já foi enviada?).",
      };
    refresh();
    return { ok: true, message: "Rascunho guardado.", id };
  }
  const { data, error } = await supabase
    .from("campaigns")
    .insert(parsed.row)
    .select("id")
    .single();
  if (error || !data)
    return { ok: false, message: "Não tens permissão para criar campanhas." };
  refresh();
  return { ok: true, message: "Rascunho guardado.", id: data.id };
}

export async function deleteCampaign(id: string): Promise<Result> {
  if (!UUID.test(id)) return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("campaigns")
    .delete()
    .eq("id", id)
    .select("id");
  if (error || !data?.length)
    return { ok: false, message: "Só se apagam rascunhos." };
  refresh();
  return { ok: true, message: "Rascunho apagado." };
}

/** Quantos clientes recebem (autorizaram este canal e cabem no filtro). */
export async function countRecipients(input: {
  channel: string;
  audience: string;
  months: string;
}): Promise<Result & { count?: number }> {
  const parsed = parseCampaign(
    { ...input, name: "x", subject: "x", body: "x" },
    siteUrl(),
  );
  if (!parsed.ok) return { ok: false, message: parsed.message };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("campaign_preview", {
    p_channel: parsed.row.channel,
    p_audience: parsed.row.audience,
    p_months: parsed.row.months,
  });
  if (error) return { ok: false, message: "Não foi possível contar." };
  const n = data ?? 0;
  return {
    ok: true,
    count: n,
    message:
      n === 1
        ? "1 cliente autorizou e recebe."
        : `${n} clientes autorizaram e recebem.`,
  };
}

export async function sendCampaign(id: string): Promise<Result> {
  if (!UUID.test(id)) return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("campaign_send", { p_id: id });
  if (error)
    return {
      ok: false,
      message:
        error.hint === "campaign_sent"
          ? "Esta campanha já foi enviada."
          : "Não foi possível enviar.",
    };
  // Começa já a enviar; o resto sai com a tarefa automática (de 5 em 5 minutos).
  await dispatchMessages(100).catch(() => null);
  refresh();
  const n = data ?? 0;
  return {
    ok: true,
    message:
      n === 1
        ? "Enviada a 1 cliente."
        : `Enviada a ${n} clientes. As mensagens saem nos próximos minutos.`,
  };
}

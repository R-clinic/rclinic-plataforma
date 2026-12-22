import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/supabase/env";
import { providersFromEnv } from "./providers";
import { reminderReplyUrl } from "./reply";
import {
  type ClinicInfo,
  parseDetails,
  parseOverdueDetails,
  renderEmail,
  renderPush,
  renderSms,
} from "./templates";

export type DispatchResult = {
  sent: number;
  test: number;
  failed: number;
  skipped: number;
};

/**
 * Envia o que a base de dados pôs na fila (lembretes, avisos de vaga, testes).
 * Corre na rota /api/mensagens/enviar (chamada pela tarefa automática) e no botão
 * "Enviar agora" das Definições. Usa a chave secreta: só no servidor.
 */
export async function dispatchMessages(
  limit = 50,
): Promise<DispatchResult | null> {
  const db = createAdminClient();
  if (!db) return null;
  const result: DispatchResult = { sent: 0, test: 0, failed: 0, skipped: 0 };

  const { data: rows, error } = await db.rpc("messages_claim", {
    p_limit: limit,
  });
  if (error)
    throw new Error(`Erro ao ler a fila de mensagens: ${error.code ?? ""}`);
  if (!rows?.length) return result;

  const [{ data: site }, { data: portal }] = await Promise.all([
    db
      .from("site_settings")
      .select("phone_e164, address, postal_code, city")
      .maybeSingle(),
    db.from("portal_settings").select("is_open").maybeSingle(),
  ]);
  const clinic: ClinicInfo = {
    phone: site?.phone_e164 ?? null,
    address: site?.address
      ? [site.address, [site.postal_code, site.city].filter(Boolean).join(" ")]
          .filter(Boolean)
          .join(", ")
      : null,
    portalOpen: Boolean(portal?.is_open),
    appUrl: siteUrl(),
  };
  const providers = providersFromEnv();
  const now = new Date();

  const base = siteUrl().replace(/\/$/, "");

  for (const r of rows) {
    const unsubUrl = r.unsub_code ? `${base}/sair/${r.unsub_code}` : null;
    const input = {
      kind: r.kind,
      channel: r.channel,
      firstName: r.first_name,
      startsAt: r.starts_at,
      offerExpiresAt: r.offer_expires_at,
      now,
      details: parseDetails(r.details),
      campaign:
        r.kind === "campaign" && r.campaign_body
          ? { subject: r.campaign_subject, body: r.campaign_body }
          : null,
      unsubUrl,
      replyUrl: reminderReplyUrl(r.kind, r.reply_code, base),
      surveyUrl:
        r.kind === "survey" && r.reply_code
          ? `${base}/inquerito/${r.reply_code}`
          : null,
      overdue:
        r.kind === "pilates_overdue" ? parseOverdueDetails(r.details) : null,
    };
    let to: string | null;
    let subject: string | null = null;
    let body: string;
    let provider: string;
    let res: { ok: true; ref: string | null } | { ok: false; error: string };
    let live: boolean;
    if (r.channel === "push") {
      // Uma notificação para cada aparelho da pessoa; aparelhos que já não existem saem da lista.
      const msg = renderPush(input);
      subject = msg.title;
      body = msg.body;
      provider = providers.push.name;
      live = providers.push.live;
      const { data: subs } = r.to_user
        ? await db
            .from("push_subscriptions")
            .select("id, endpoint, p256dh, auth")
            .eq("user_id", r.to_user)
        : { data: [] };
      to = subs?.length
        ? `app (${subs.length} ${subs.length === 1 ? "aparelho" : "aparelhos"})`
        : null;
      let okCount = 0;
      let lastError = "Sem aparelhos com notificações ligadas.";
      for (const sub of subs ?? []) {
        const out = await providers.push.send(
          sub,
          JSON.stringify({ ...msg, url: `${base}${msg.url}` }),
        );
        if (out.ok) {
          okCount++;
          await db
            .from("push_subscriptions")
            .update({ last_used_at: now.toISOString() })
            .eq("id", sub.id);
        } else {
          lastError = out.error;
          if (out.gone)
            await db.from("push_subscriptions").delete().eq("id", sub.id);
        }
      }
      res = okCount
        ? { ok: true, ref: `${okCount}/${subs?.length ?? 0}` }
        : { ok: false, error: lastError };
      if (!subs?.length) to = null;
    } else if (r.channel === "sms") {
      to = r.to_phone;
      body = renderSms(input, clinic);
      provider = providers.sms.name;
      live = providers.sms.live;
      res = to
        ? await providers.sms.send(
            to,
            body,
            r.sms_sender ?? "Rclinic",
            r.kind === "campaign",
          )
        : { ok: false, error: "Sem telemóvel." };
    } else {
      to = r.to_email;
      const e = renderEmail(input, clinic);
      subject = e.subject;
      body = e.text;
      provider = providers.email.name;
      live = providers.email.live;
      res = to
        ? await providers.email.send({
            to,
            subject: e.subject ?? "Rclinic",
            text: e.text,
            html: e.html,
            ...(unsubUrl
              ? {
                  headers: {
                    "List-Unsubscribe": `<${base}/api/sair/${r.unsub_code}>`,
                    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
                  },
                }
              : {}),
          })
        : { ok: false, error: "Sem email." };
    }
    const status = !to
      ? "skipped"
      : res.ok
        ? live
          ? "sent"
          : "test"
        : "failed";
    await db.rpc("messages_mark", {
      p_id: r.id,
      p_status: status,
      p_to: to ?? "",
      p_subject: subject ?? "",
      p_body: body,
      p_provider: provider,
      p_provider_ref: res.ok ? (res.ref ?? "") : "",
      p_error: res.ok ? "" : res.error,
    });
    result[
      status === "sent"
        ? "sent"
        : status === "test"
          ? "test"
          : status === "failed"
            ? "failed"
            : "skipped"
    ]++;
  }
  return result;
}

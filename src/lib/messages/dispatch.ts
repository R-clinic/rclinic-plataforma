import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/supabase/env";
import { providersFromEnv } from "./providers";
import { type ClinicInfo, renderEmail, renderSms } from "./templates";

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

  for (const r of rows) {
    const input = {
      kind: r.kind,
      channel: r.channel,
      firstName: r.first_name,
      startsAt: r.starts_at,
      offerExpiresAt: r.offer_expires_at,
      now,
    };
    let to: string | null;
    let subject: string | null = null;
    let body: string;
    let provider: string;
    let res;
    if (r.channel === "sms") {
      to = r.to_phone;
      body = renderSms(input, clinic);
      provider = providers.sms.name;
      res = to
        ? await providers.sms.send(to, body, r.sms_sender ?? "Rclinic")
        : ({ ok: false, error: "Sem telemóvel." } as const);
    } else {
      to = r.to_email;
      const e = renderEmail(input, clinic);
      subject = e.subject;
      body = e.text;
      provider = providers.email.name;
      res = to
        ? await providers.email.send({
            to,
            subject: e.subject ?? "Rclinic",
            text: e.text,
            html: e.html,
          })
        : ({ ok: false, error: "Sem email." } as const);
    }
    const live =
      r.channel === "sms" ? providers.sms.live : providers.email.live;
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

import { sendNotification } from "web-push";
import { clean } from "@/lib/supabase/env";

/**
 * Fornecedores de envio. Sem fornecedor configurado, nada sai: a mensagem fica no
 * registo como "modo de teste" (estado `test`). Trocar de fornecedor de SMS = escrever
 * outro `SmsProvider` e escolhê-lo em SMS_PROVIDER, sem mexer no resto.
 */
export type SendResult =
  { ok: true; ref: string | null } | { ok: false; error: string };

export type SmsProvider = {
  name: string;
  live: boolean;
  send(
    to: string,
    text: string,
    sender: string,
    marketing?: boolean,
  ): Promise<SendResult>;
};

export type EmailProvider = {
  name: string;
  live: boolean;
  send(msg: {
    to: string;
    subject: string;
    text: string;
    html: string | null;
    /** Ex.: List-Unsubscribe nas campanhas. */
    headers?: Record<string, string>;
    /** Ex.: o PDF da fatura-recibo (conteúdo em base64). */
    attachments?: { name: string; contentBase64: string }[];
  }): Promise<SendResult>;
};

export type PushTarget = { endpoint: string; p256dh: string; auth: string };
/** `gone`: o aparelho já não aceita notificações (apagar o registo). */
export type PushResult = SendResult & { gone?: boolean };

export type PushProvider = {
  name: string;
  live: boolean;
  send(target: PushTarget, payload: string): Promise<PushResult>;
};

const testSms: SmsProvider = {
  name: "teste",
  live: false,
  send: async () => ({ ok: true, ref: null }),
};
const testEmail: EmailProvider = {
  name: "teste",
  live: false,
  send: async () => ({ ok: true, ref: null }),
};

const testPush: PushProvider = {
  name: "teste",
  live: false,
  send: async () => ({ ok: true, ref: null }),
};

/** Notificações na app (Web Push, chaves VAPID). O conteúdo vai cifrado para o aparelho. */
function vapidPush(
  publicKey: string,
  privateKey: string,
  subject: string,
): PushProvider {
  return {
    name: "webpush",
    live: true,
    send: async (t, payload) => {
      try {
        const res = await sendNotification(
          { endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } },
          payload,
          {
            vapidDetails: { subject, publicKey, privateKey },
            TTL: 12 * 3600,
            timeout: 10_000,
          },
        );
        return { ok: true, ref: String(res.statusCode) };
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        return {
          ok: false,
          error: `Notificação ${code ?? "erro de rede"}`,
          gone: code === 404 || code === 410,
        };
      }
    },
  };
}

const BREVO = "https://api.brevo.com/v3";

async function brevoPost(
  path: string,
  key: string,
  body: unknown,
): Promise<SendResult> {
  try {
    const res = await fetch(`${BREVO}${path}`, {
      method: "POST",
      headers: {
        "api-key": key,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    const data = (await res.json().catch(() => ({}))) as {
      messageId?: unknown;
      message?: unknown;
    };
    if (!res.ok) {
      return {
        ok: false,
        error: `Brevo ${res.status}: ${String(data.message ?? "erro").slice(0, 200)}`,
      };
    }
    return {
      ok: true,
      ref: data.messageId != null ? String(data.messageId) : null,
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.name : "erro de rede" };
  }
}

function brevoSms(key: string): SmsProvider {
  return {
    name: "brevo",
    live: true,
    send: (to, text, sender, marketing) =>
      brevoPost("/transactionalSMS/send", key, {
        sender,
        recipient: to.replace(/^\+/, ""),
        content: text,
        type: marketing ? "marketing" : "transactional",
      }),
  };
}

function brevoEmail(
  key: string,
  from: string,
  fromName: string,
): EmailProvider {
  return {
    name: "brevo",
    live: true,
    send: ({ to, subject, text, html, headers, attachments }) =>
      brevoPost("/smtp/email", key, {
        sender: { email: from, name: fromName },
        to: [{ email: to }],
        subject,
        textContent: text,
        ...(html ? { htmlContent: html } : {}),
        ...(headers ? { headers } : {}),
        ...(attachments?.length
          ? {
              attachment: attachments.map((a) => ({
                name: a.name,
                content: a.contentBase64,
              })),
            }
          : {}),
      }),
  };
}

/** Escolhe os fornecedores pelas variáveis de ambiente (ver .env.example). */
export function providersFromEnv(
  env: Record<string, string | undefined> = process.env,
): {
  sms: SmsProvider;
  email: EmailProvider;
  push: PushProvider;
} {
  const key = clean(env.BREVO_API_KEY);
  const smsChoice = clean(env.SMS_PROVIDER)?.toLowerCase();
  const emailChoice = clean(env.EMAIL_PROVIDER)?.toLowerCase();
  const from = clean(env.EMAIL_FROM);
  return {
    sms: smsChoice === "brevo" && key ? brevoSms(key) : testSms,
    email:
      emailChoice === "brevo" && key && from
        ? brevoEmail(key, from, clean(env.EMAIL_FROM_NAME) ?? "Rclinic")
        : testEmail,
    push: pushFromEnv(env),
  };
}

/** Chave pública para os navegadores (pode ser mostrada); a privada só no servidor. */
export function vapidPublicKey(
  env: Record<string, string | undefined> = process.env,
): string | null {
  return clean(env.VAPID_PUBLIC_KEY) ?? null;
}

function pushFromEnv(env: Record<string, string | undefined>): PushProvider {
  const pub = clean(env.VAPID_PUBLIC_KEY);
  const priv = clean(env.VAPID_PRIVATE_KEY);
  const subject = clean(env.VAPID_SUBJECT);
  return pub && priv && subject && /^(mailto:|https:)/.test(subject)
    ? vapidPush(pub, priv, subject)
    : testPush;
}

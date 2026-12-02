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
  send(to: string, text: string, sender: string): Promise<SendResult>;
};

export type EmailProvider = {
  name: string;
  live: boolean;
  send(msg: {
    to: string;
    subject: string;
    text: string;
    html: string | null;
  }): Promise<SendResult>;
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
    send: (to, text, sender) =>
      brevoPost("/transactionalSMS/send", key, {
        sender,
        recipient: to.replace(/^\+/, ""),
        content: text,
        type: "transactional",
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
    send: ({ to, subject, text, html }) =>
      brevoPost("/smtp/email", key, {
        sender: { email: from, name: fromName },
        to: [{ email: to }],
        subject,
        textContent: text,
        ...(html ? { htmlContent: html } : {}),
      }),
  };
}

/** Escolhe os fornecedores pelas variáveis de ambiente (ver .env.example). */
export function providersFromEnv(
  env: Record<string, string | undefined> = process.env,
): {
  sms: SmsProvider;
  email: EmailProvider;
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
  };
}

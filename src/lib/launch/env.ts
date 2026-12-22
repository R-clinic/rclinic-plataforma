import "server-only";
import { moloniCredsFromEnv } from "@/lib/billing/moloni";
import { providersFromEnv } from "@/lib/messages/providers";
import { paymentProviderFromEnv } from "@/lib/payments/providers";
import { clean } from "@/lib/supabase/env";
import type { EnvFlags } from "./checklist";

/**
 * O que a página «Pronto para arrancar?» precisa de saber das variáveis da Vercel:
 * só sim/não, nunca os valores. Usa as mesmas regras que os envios verdadeiros.
 */
export function envFlagsFrom(
  env: Record<string, string | undefined> = process.env,
): EnvFlags {
  const p = providersFromEnv(env);
  return {
    email: p.email.name !== "teste",
    sms: p.sms.name !== "teste",
    push: p.push.name !== "teste",
    moloni: moloniCredsFromEnv(env) !== null,
    payments: paymentProviderFromEnv(env).name !== "teste",
    oauth: Boolean(clean(env.CLIENT_OAUTH_PROVIDERS)),
    secretKey: Boolean(clean(env.SUPABASE_SECRET_KEY)),
    domain: /^https:\/\/agenda\.rclinicvagos\.pt\/?$/.test(
      clean(env.NEXT_PUBLIC_SITE_URL) ?? "",
    ),
  };
}

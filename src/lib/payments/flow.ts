import "server-only";
import { processInvoiceJobs } from "@/lib/billing/invoicing";
import { createAdminClient } from "@/lib/supabase/admin";
import { paymentProviderFromEnv, type PaymentProvider } from "./providers";
import { onlineError, type OnlineMethod } from "./rules";

/** As funções aceitam null (os tipos gerados não o dizem). */
const orNull = (v: string | null | undefined) => (v ?? null) as string;

type DbError = { code?: string; hint?: string | null; message?: string };

export type StartOutcome =
  { ok: true; id: string } | { ok: false; message: string };

/**
 * Começa um pagamento online:
 *  1. a BD cria a tentativa e calcula o valor (`create`, chamada com a sessão de quem paga);
 *  2. a empresa de pagamentos envia o pedido MB WAY ou dá a referência;
 *  3. o servidor (chave secreta) guarda a referência — ou marca como falhado.
 * O telemóvel do MB WAY só passa pela empresa; na BD ficam os 3 últimos algarismos.
 */
export async function startOnlinePayment(
  create: (
    provider: string,
  ) => PromiseLike<{ data: unknown; error: DbError | null }>,
  method: OnlineMethod,
  phone: string | null,
  provider: PaymentProvider = paymentProviderFromEnv(),
): Promise<StartOutcome> {
  const admin = createAdminClient();
  if (!admin)
    return {
      ok: false,
      message: "Os pagamentos online estão indisponíveis de momento.",
    };
  const { data, error } = await create(provider.name);
  if (error) return { ok: false, message: onlineError(error) };
  const row = (data ?? {}) as {
    id?: string;
    amount_cents?: number;
    expires_at?: string;
  };
  if (!row.id) return { ok: false, message: onlineError(null) };

  const res = await provider.start({
    paymentId: row.id,
    amountCents: row.amount_cents ?? 0,
    method,
    phone,
    expiresAt: row.expires_at ?? "",
  });
  if (!res.ok) {
    await admin.rpc("online_payment_fail", {
      p_id: row.id,
      p_error: res.error,
    });
    return {
      ok: false,
      message:
        method === "mbway"
          ? "Não foi possível enviar o pedido MB WAY. Confirme o número ou escolha a referência Multibanco."
          : "Não foi possível criar a referência. Tente outra vez.",
    };
  }
  await admin.rpc("online_payment_attach", {
    p_id: row.id,
    p_provider_ref: orNull(res.ref),
    p_entity: orNull(res.entity),
    p_reference: orNull(res.reference),
    p_phone_hint: orNull(phone ? phone.slice(-3) : null),
    p_expires_at: orNull(res.expiresAt),
  });
  return { ok: true, id: row.id };
}

/** Regista o pagamento como recebido (aviso da empresa ou, em teste, o botão). */
export async function confirmOnlinePayment(
  id: string,
  providerRef: string | null,
) {
  const admin = createAdminClient();
  if (!admin) return { ok: false as const };
  const { data, error } = await admin.rpc("online_payment_confirm", {
    p_id: id,
    p_provider_ref: orNull(providerRef),
  });
  if (error) return { ok: false as const };
  // Fatura-recibo no Moloni logo a seguir (se a BD a pediu); a tarefa automática repete se falhar.
  const job = (data as { job?: string | null } | null)?.job;
  if (job) await processInvoiceJobs({ jobId: job }).catch(() => null);
  return { ok: true as const };
}

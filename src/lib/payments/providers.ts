import { clean } from "@/lib/supabase/env";
import type { OnlineMethod } from "./rules";

/**
 * Empresa que trata dos pagamentos online (MB WAY e referência Multibanco).
 * Ainda não foi escolhida (ifthenpay, Eupago ou easypay): sem PAYMENTS_PROVIDER
 * fica o **modo de teste** — nada é cobrado, a referência não serve para pagar e
 * o pagamento confirma-se com um botão «Simular pagamento recebido».
 * Ligar uma empresa = escrever outro `PaymentProvider` e escolhê-lo em
 * PAYMENTS_PROVIDER, sem mexer no resto.
 */
export type StartInput = {
  paymentId: string;
  amountCents: number;
  method: OnlineMethod;
  /** Só MB WAY: 9 algarismos (912345678). Não se guarda. */
  phone: string | null;
  expiresAt: string;
};

export type StartResult =
  | {
      ok: true;
      ref: string | null;
      entity?: string;
      reference?: string;
      expiresAt?: string;
    }
  | { ok: false; error: string };

/** Confirmação vinda da empresa (aviso no endereço /api/pagamentos/confirmar). */
export type ProviderCallback = {
  paymentId: string;
  providerRef: string | null;
  paid: boolean;
};

export type PaymentProvider = {
  name: string;
  live: boolean;
  start(input: StartInput): Promise<StartResult>;
  /** Lê e confirma (com a chave da empresa) um aviso de pagamento. */
  parseCallback(request: Request): Promise<ProviderCallback | null>;
};

/** Referência de teste: 9 algarismos tirados do id (sempre a mesma para o mesmo pagamento). */
export function testReference(id: string) {
  const digits = id.replace(/\D/g, "").padEnd(9, "0");
  return digits.slice(0, 9);
}

export const testProvider: PaymentProvider = {
  name: "teste",
  live: false,
  start: async (i) =>
    i.method === "mbway"
      ? { ok: true, ref: `TESTE-${i.paymentId.slice(0, 8)}` }
      : {
          ok: true,
          ref: `TESTE-${i.paymentId.slice(0, 8)}`,
          entity: "00000",
          reference: testReference(i.paymentId),
        },
  // Em modo de teste não há avisos de fora: confirma-se pelo botão.
  parseCallback: async () => null,
};

/** Escolhe a empresa pelas variáveis de ambiente (ver .env.example). */
export function paymentProviderFromEnv(
  env: Record<string, string | undefined> = process.env,
): PaymentProvider {
  const choice = clean(env.PAYMENTS_PROVIDER)?.toLowerCase();
  // Nenhuma empresa ligada ainda: qualquer valor fica em modo de teste.
  void choice;
  return testProvider;
}

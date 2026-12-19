/**
 * Pagamentos online: regras e textos partilhados entre servidor e navegador.
 * As contas e as regras a sério estão na base de dados (online_payments); aqui só
 * se lê o que ela devolve com cuidado e se escolhem os textos em português.
 */
import { normalizePhone } from "@/lib/phone";

export type OnlineMethod = "mbway" | "mb_reference";
export type PayableKind = "pilates" | "pack" | "appointment";

/** Uma coisa por pagar (chave estável: m:/p:/a:). */
export type Payable = {
  key: string;
  kind: PayableKind;
  label: string;
  amountCents: number;
  dueOn: string | null;
  overdue: boolean;
};

export type OnlinePaymentStatus =
  "pending" | "paid" | "failed" | "cancelled" | "expired";

export type OnlinePayment = {
  id: string;
  method: OnlineMethod;
  amountCents: number;
  status: OnlinePaymentStatus;
  entity: string | null;
  reference: string | null;
  phoneHint: string | null;
  expiresAt: string;
  paidAt: string | null;
  createdAt: string;
  lines: { label: string; amountCents: number }[];
};

export const METHOD_NAME: Record<OnlineMethod, string> = {
  mbway: "MB WAY",
  mb_reference: "Referência Multibanco",
};

export const STATUS_NAME: Record<OnlinePaymentStatus, string> = {
  pending: "À espera do pagamento",
  paid: "Pago",
  failed: "Não foi possível",
  cancelled: "Cancelado",
  expired: "Expirou",
};

export const KIND_NAME: Record<PayableKind, string> = {
  pilates: "Mensalidade do Pilates",
  pack: "Pack",
  appointment: "Consulta em dívida",
};

/**
 * As 7 possibilidades escolhidas pelo Rodrigo (2026-12-19), cada uma com o seu
 * interruptor. `column` = coluna em online_payment_settings; sem coluna = ainda
 * por fazer (parte B ou C).
 */
export const ONLINE_OPTIONS: {
  id: string;
  label: string;
  description: string;
  column?: "allow_pilates" | "allow_packs" | "allow_debts" | "allow_requests";
  soon?: string;
}[] = [
  {
    id: "pilates",
    label: "Mensalidade do Pilates",
    description:
      "O cliente paga na área de cliente os meses por pagar (até ao mês seguinte).",
    column: "allow_pilates",
  },
  {
    id: "packs",
    label: "Packs",
    description: "O que falta pagar dos packs vendidos ao cliente.",
    column: "allow_packs",
  },
  {
    id: "debts",
    label: "Consultas em dívida",
    description: "Consultas já feitas («Chegou» ou «Concluída») sem pagamento.",
    column: "allow_debts",
  },
  {
    id: "requests",
    label: "Pedido de pagamento por email",
    description:
      "A receção escolhe o que pedir na ficha do cliente e o cliente recebe um link para pagar (sem precisar de entrar).",
    column: "allow_requests",
  },
  {
    id: "before",
    label: "Pagar antes da consulta",
    description:
      "Consultas marcadas pela receção podem ser pagas antes, sem ser obrigatório.",
    soon: "Parte B",
  },
  {
    id: "single",
    label: "Aula avulsa ou experimental de Pilates",
    description: "Pagar ao reservar uma aula avulsa ou experimental.",
    soon: "Parte B",
  },
  {
    id: "booking",
    label: "Pagar ao marcar online",
    description:
      "O cliente paga logo ao marcar; se não pagar a tempo, a hora fica livre outra vez.",
    soon: "Parte C",
  },
];

const num = (v: unknown) => (typeof v === "number" ? v : Number(v ?? 0));
const str = (v: unknown) => (typeof v === "string" ? v : null);

export function parsePayables(v: unknown): Payable[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((x) => {
    const o = (x ?? {}) as Record<string, unknown>;
    const kind = o.kind;
    if (
      typeof o.key !== "string" ||
      (kind !== "pilates" && kind !== "pack" && kind !== "appointment")
    )
      return [];
    return [
      {
        key: o.key,
        kind,
        label: str(o.label) ?? "",
        amountCents: num(o.amount_cents),
        dueOn: str(o.due_on),
        overdue: o.overdue === true,
      },
    ];
  });
}

export function parseOnlinePayment(v: unknown): OnlinePayment | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (typeof o.id !== "string") return null;
  const status = (
    ["pending", "paid", "failed", "cancelled", "expired"] as const
  ).find((s) => s === o.status);
  return {
    id: o.id,
    method: o.method === "mbway" ? "mbway" : "mb_reference",
    amountCents: num(o.amount_cents),
    status: status ?? "pending",
    entity: str(o.mb_entity),
    reference: str(o.mb_reference),
    phoneHint: str(o.phone_hint),
    expiresAt: str(o.expires_at) ?? "",
    paidAt: str(o.paid_at),
    createdAt: str(o.created_at) ?? "",
    lines: Array.isArray(o.lines)
      ? o.lines.map((l) => {
          const x = (l ?? {}) as Record<string, unknown>;
          return {
            label: str(x.label) ?? "",
            amountCents: num(x.amount_cents),
          };
        })
      : [],
  };
}

/** Soma das linhas escolhidas (só para mostrar; a BD volta a somar). */
export function totalOf(lines: Payable[], keys: Iterable<string>) {
  const set = new Set(keys);
  return lines
    .filter((l) => set.has(l.key))
    .reduce((s, l) => s + l.amountCents, 0);
}

/**
 * Telemóvel para o MB WAY: só números portugueses de telemóvel (9x).
 * Devolve os 9 algarismos ou null.
 */
export function mbwayPhone(raw: string): string | null {
  const e164 = normalizePhone(raw);
  if (!e164 || !/^\+3519[1236]\d{7}$/.test(e164)) return null;
  return e164.slice(4);
}

/** "123 456 789" (referência Multibanco com espaços, como no multibanco). */
export function formatReference(ref: string | null) {
  return ref ? ref.replace(/(\d{3})(?=\d)/g, "$1 ") : "";
}

/** Erros da BD (hint) → mensagem para o cliente ou para a receção. */
export const ONLINE_HINTS: Record<string, string> = {
  online_off: "Os pagamentos online não estão disponíveis.",
  online_lines: "Escolha o que quer pagar.",
  online_changed:
    "Alguma coisa já não está por pagar (ou já tem um pagamento em curso). Atualize a página.",
  online_method: "Escolha MB WAY ou referência Multibanco.",
  online_amount: "Valor inválido.",
  online_too_many: "Já tem pagamentos em curso. Conclua-os primeiro.",
  online_request: "Este pedido de pagamento já não está válido.",
  online_provider: "Os pagamentos online estão indisponíveis de momento.",
  note_required: "Escreve o motivo.",
  not_found: "Já não existe ou já foi tratado.",
};

export function onlineError(
  error: { code?: string; hint?: string | null } | null | undefined,
  fallback = "Não foi possível continuar. Tente outra vez.",
) {
  if (!error) return fallback;
  if (error.code === "42501") return "Sem permissão.";
  if (error.hint && ONLINE_HINTS[error.hint]) return ONLINE_HINTS[error.hint];
  return fallback;
}

/** Definições → Pagamentos online. */
export type OnlineSettingsForm = {
  allow_pilates: boolean;
  allow_packs: boolean;
  allow_debts: boolean;
  allow_requests: boolean;
  method_mbway: boolean;
  method_reference: boolean;
  reference_days: string;
  request_days: string;
};

export function parseOnlineSettings(f: OnlineSettingsForm):
  | {
      ok: true;
      value: Omit<OnlineSettingsForm, "reference_days" | "request_days"> & {
        reference_days: number;
        request_days: number;
      };
    }
  | { ok: false; message: string } {
  if (!f.method_mbway && !f.method_reference)
    return {
      ok: false,
      message: "Escolhe pelo menos uma forma de pagamento.",
    };
  const ref = Number(f.reference_days);
  if (!Number.isInteger(ref) || ref < 1 || ref > 30)
    return {
      ok: false,
      message: "A referência Multibanco vale de 1 a 30 dias.",
    };
  const req = Number(f.request_days);
  if (!Number.isInteger(req) || req < 1 || req > 60)
    return { ok: false, message: "O link do pedido vale de 1 a 60 dias." };
  return {
    ok: true,
    value: { ...f, reference_days: ref, request_days: req },
  };
}

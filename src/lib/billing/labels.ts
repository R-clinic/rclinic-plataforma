import { formatEuros } from "@/lib/money";

/** Estado da fatura de um recebimento. Não existe "sem fatura" (dúvida n.º 28). */
export type InvoiceState = "pending" | "nif" | "final" | "voided";

export const INVOICE_STATE_LABEL: Record<InvoiceState, string> = {
  pending: "Por faturar",
  nif: "Faturado com NIF",
  final: "Faturado a consumidor final",
  voided: "Anulado",
};

export const PAYMENT_KIND_LABEL: Record<string, string> = {
  appointment: "Marcação",
  pack: "Pack",
  pilates_monthly: "Mensalidade de Pilates",
  pilates_single: "Aula de Pilates",
  pilates_adjustment: "Acerto anual de Pilates",
  product: "Produto",
  other: "Outro",
};

/** Erros da base de dados (hint) → mensagem para a receção. */
export const BILLING_HINTS: Record<string, string> = {
  invoice_codes_sessions: "O n.º de sessões vai de 1 a 200.",
  invoice_codes_split:
    "O total não se divide certo pelo n.º de sessões: confirma as sessões ou os pagamentos escolhidos.",
  invoice_credential: "Escolhe uma credencial ativa deste cliente.",
  pack_client: "Este pack não é deste cliente.",
  pack_cancelled: "Este pack foi cancelado.",
  pack_service: "Este pack não inclui este serviço.",
  pack_expired: "O pack já terminou nessa data.",
  pack_empty: "Este pack já não tem sessões.",
  pack_inactive: "Este pack não está disponível.",
  pack_services: "Escolhe pelo menos um serviço.",
  pack_dates: "A data de fim não pode ser antes do início.",
  payment_client: "Isto não é deste cliente.",
  invoice_number: "Escreve o número da fatura.",
  invoice_nif: "O NIF tem 9 algarismos.",
  invoice_exists:
    "Este pagamento já tem fatura. Anula-a primeiro para corrigir.",
  invoicing_off:
    "A faturação no Moloni está desligada (Definições → Faturação).",
  invoice_payments: "Escolhe entre 1 e 50 pagamentos.",
  invoice_clients: "Uma fatura só pode juntar pagamentos do mesmo cliente.",
  invoice_pending: "Um dos pagamentos já está a ser faturado no Moloni.",
  invoice_nif_required:
    "A partir deste valor a fatura tem de levar o NIF do cliente.",
  note_required: "Escreve o motivo.",
  sale_method: "Escolhe a forma de pagamento.",
  sale_lines: "Junta pelo menos uma linha à venda.",
  sale_date: "Data do pagamento inválida.",
  sale_amount:
    "Confere os valores: não podem passar o que falta pagar (marcação) nem o preço (pack).",
  sale_appointment:
    "Marcação não encontrada, cancelada ou já paga com um pack.",
  sale_debt: "Só marcações e packs podem ficar em dívida.",
  sale_note: "Escreve a que se refere o pagamento.",
  sale_delivery: "Escolhe se a fatura é impressa ou enviada por email.",
  sale_no_email: "O cliente não tem email na ficha: escolhe imprimir.",
  sale_product: "Produto não encontrado ou desativado.",
  sale_quantity: "Quantidade de 1 a 99.",
  sale_no_stock:
    "Não há stock deste produto (está escolhido «Não vender sem stock» em Definições → Produtos).",
  stock_product: "Produto não encontrado.",
  stock_qty: "Quantidade inválida.",
  stock_reason: "Escreve o motivo do acerto.",
  stock_kind: "Movimento inválido.",
  not_found: "Já não existe ou já foi anulado.",
  range: "Período inválido.",
};

export function billingError(
  error: { code?: string; hint?: string | null; message?: string },
  fallback = "Não foi possível guardar.",
) {
  if (error.code === "42501") return "Não tens permissão para isto.";
  if (error.hint && BILLING_HINTS[error.hint]) return BILLING_HINTS[error.hint];
  return fallback;
}

/** "3 de 10 sessões" + prazo. */
export function packSummary(p: {
  sessions_total: number;
  used: number;
  expires_on: string | null;
}) {
  const left = p.sessions_total - p.used;
  return `${left} de ${p.sessions_total} ${p.sessions_total === 1 ? "sessão" : "sessões"} por usar`;
}

export function euros(cents: number) {
  return formatEuros(cents);
}

/** Estado da emissão no Moloni (na Caixa). */
export const INVOICE_JOB_LABEL: Record<string, string> = {
  queued: "A emitir no Moloni…",
  processing: "A emitir no Moloni…",
  issued: "Emitida",
  test: "Teste (não emitida)",
  failed: "Erro no Moloni",
  cancelled: "Cancelada",
};

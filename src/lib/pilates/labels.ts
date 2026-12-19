/** Nomes em português para o Pilates (partilhados entre servidor e cliente). */

export type EnrollmentKind = "fixed" | "single" | "makeup" | "trial";
export type EnrollmentStatus =
  | "booked"
  | "attended"
  | "no_show"
  | "cancelled_on_time"
  | "cancelled_late"
  | "withdrawn"
  | "session_cancelled";
export type PaymentMethod = "cash" | "mbway" | "card" | "transfer" | "other";
export type PaymentKind =
  "pilates_monthly" | "pilates_single" | "pilates_adjustment" | "other";

export const KIND_LABEL: Record<EnrollmentKind, string> = {
  fixed: "Fixo",
  single: "Avulsa",
  makeup: "Reposição",
  trial: "Experimental",
};

export const STATUS_LABEL: Record<EnrollmentStatus, string> = {
  booked: "Inscrito",
  attended: "Veio",
  no_show: "Faltou",
  cancelled_on_time: "Desmarcou a tempo",
  cancelled_late: "Desmarcou tarde",
  withdrawn: "Deixou o lugar fixo",
  session_cancelled: "Aula cancelada",
};

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: "Dinheiro",
  mbway: "MB WAY",
  card: "Multibanco / cartão",
  transfer: "Transferência",
  other: "Outro",
};

/** Formas de pagamento incluindo as só online (referência Multibanco paga pelo cliente). */
export type AnyPaymentMethod = PaymentMethod | "mb_reference";

export const ANY_METHOD_LABEL: Record<AnyPaymentMethod, string> = {
  ...METHOD_LABEL,
  mb_reference: "Referência Multibanco",
};

/** "MB WAY", ou "Online · MB WAY" quando o cliente pagou online. */
export function paymentMethodLabel(method: string, online = false) {
  const label = ANY_METHOD_LABEL[method as AnyPaymentMethod] ?? method;
  return online ? `Online · ${label}` : label;
}

export const PAYMENT_KIND_LABEL: Record<PaymentKind, string> = {
  pilates_monthly: "Mensalidade de Pilates",
  pilates_single: "Aula avulsa",
  pilates_adjustment: "Acerto anual",
  other: "Outro",
};

export const WEEKDAYS = [
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
  "Domingo",
] as const;

/** 1 (segunda) … 7 (domingo) → "Segunda" */
export const weekdayName = (n: number) => WEEKDAYS[n - 1] ?? "";

export function isActiveStatus(s: EnrollmentStatus): boolean {
  return s === "booked" || s === "attended" || s === "no_show";
}

type DbError = { code?: string; message?: string; hint?: string | null };

/**
 * Erros da base de dados → mensagem para a receção. As regras do Pilates já
 * devolvem a mensagem em português (com uma pista); os outros traduzem-se aqui.
 */
export function pilatesError(
  e: DbError,
  fallback = "Não foi possível guardar.",
): string {
  if (e.code === "42501") return "Não tens permissão para isto.";
  if (e.code === "23514" && e.hint && e.message) return e.message;
  if (e.code === "23P01")
    return e.hint === "conflict_resource" || e.hint === "conflict_staff"
      ? "O estúdio ou o instrutor já estão ocupados nessa hora."
      : "Esta pessoa já tem um lugar fixo nesta turma nessas datas.";
  if (e.code === "23505") return "Já está registado.";
  return fallback;
}

/**
 * Link «Confirmar ou desmarcar» dos lembretes de consulta (/r/<código>).
 * A página abre sem entrar: só mostra o dia e a hora (nunca serviço, profissional
 * ou nome). Regras na BD: `reminder_reply_info` / `reminder_reply`.
 */
export const REPLY_CODE = /^[0-9a-f]{16}$/;

export type ReplyState =
  "open" | "confirmed" | "cancelled" | "past" | "invalid";

const STATES: readonly ReplyState[] = [
  "open",
  "confirmed",
  "cancelled",
  "past",
  "invalid",
];

export function parseReplyState(v: unknown): ReplyState {
  return STATES.includes(v as ReplyState) ? (v as ReplyState) : "invalid";
}

/** Texto depois de responder (ou ao abrir um link já usado). */
export function replyResultText(state: ReplyState): string {
  switch (state) {
    case "confirmed":
      return "Obrigado! Fica confirmado. Até lá.";
    case "cancelled":
      return "A consulta foi desmarcada. Obrigado por avisar: a hora fica livre para outra pessoa.";
    case "past":
      return "Este link já não está ativo porque a hora da consulta já passou.";
    case "open":
      return "";
    case "invalid":
      return "Este link não é válido. Se precisar, ligue para a receção.";
  }
}

/**
 * Aviso antes de desmarcar. A menos de `cutoffHours` horas fica registado como
 * «desmarcou tarde» (decisão do Rodrigo: desmarca sempre, para libertar a hora).
 */
export function cancelWarning(late: boolean, cutoffHours: number): string {
  return late
    ? `Faltam menos de ${cutoffHours} horas, por isso fica registado como desmarcação em cima da hora. Mesmo assim, obrigado por avisar.`
    : "A hora fica livre para outra pessoa.";
}

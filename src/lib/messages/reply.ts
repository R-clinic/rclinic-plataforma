/**
 * Link «Confirmar ou desmarcar» dos lembretes de consulta e de aula de Pilates (/r/<código>).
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

/** Link do lembrete: só nos lembretes de consulta e de aula com código. */
export function reminderReplyUrl(
  kind: string,
  code: string | null,
  base: string,
): string | null {
  return (kind === "reminder" || kind === "class_reminder") && code
    ? `${base}/r/${code}`
    : null;
}

/** Consulta ou aula de Pilates (a BD diz qual, `reminder_reply_info.what`). */
export type ReplyWhat = "appointment" | "class";

export function parseReplyWhat(v: unknown): ReplyWhat {
  return v === "class" ? "class" : "appointment";
}

/** «consulta» / «aula». */
export function replyNoun(what: ReplyWhat): string {
  return what === "class" ? "aula" : "consulta";
}

/** Texto depois de responder (ou ao abrir um link já usado). */
export function replyResultText(
  state: ReplyState,
  what: ReplyWhat = "appointment",
): string {
  const noun = replyNoun(what);
  switch (state) {
    case "confirmed":
      return "Obrigado! Fica confirmado. Até lá.";
    case "cancelled":
      return what === "class"
        ? "A aula foi desmarcada. Obrigado por avisar: o lugar fica livre para outra pessoa."
        : "A consulta foi desmarcada. Obrigado por avisar: a hora fica livre para outra pessoa.";
    case "past":
      return `Este link já não está ativo porque a hora da ${noun} já passou.`;
    case "open":
      return "";
    case "invalid":
      return "Este link não é válido. Se precisar, ligue para a receção.";
  }
}

/**
 * Aviso antes de desmarcar.
 * Consulta: a menos de `cutoffHours` horas fica registado como «desmarcou tarde»
 * (decisão do Rodrigo: desmarca sempre, para libertar a hora).
 * Aula: as regras de sempre do Pilates — a tempo fica com uma reposição (`makeup`),
 * a menos de `cutoffHours` horas perde a aula.
 */
export function cancelWarning(
  late: boolean,
  cutoffHours: number,
  what: ReplyWhat = "appointment",
  makeup = false,
): string {
  if (what === "class") {
    if (late)
      return `Faltam menos de ${cutoffHours} horas, por isso esta aula não dá reposição. Mesmo assim, obrigado por avisar: o lugar fica livre para outra pessoa.`;
    return makeup
      ? "Fica com uma reposição para marcar noutra aula. O lugar fica livre para outra pessoa."
      : "O lugar fica livre para outra pessoa.";
  }
  return late
    ? `Faltam menos de ${cutoffHours} horas, por isso fica registado como desmarcação em cima da hora. Mesmo assim, obrigado por avisar.`
    : "A hora fica livre para outra pessoa.";
}

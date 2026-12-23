/**
 * «Ligamos-lhe» (pedido de contacto no site): validação do formulário, nomes e erros em PT.
 * Sem texto livre: só nome, telemóvel, melhor altura e a especialidade da página.
 */
import { normalizePhone } from "@/lib/phone";

export type CallbackPreferred = "morning" | "afternoon" | "any";

export const PREFERRED_LABEL: Record<CallbackPreferred, string> = {
  morning: "De manhã",
  afternoon: "À tarde",
  any: "A qualquer hora",
};

/** Dias até se apagarem o nome e o telemóvel depois de tratado (BD: callback_requests_cleanup). */
export const CALLBACK_KEEP_DAYS = 30;

export type CallbackInput = {
  name: string;
  phone: string;
  preferred: CallbackPreferred;
  consent: boolean;
};

export function parseCallbackForm(form: {
  name?: unknown;
  phone?: unknown;
  preferred?: unknown;
  consent?: unknown;
}): { ok: true; value: CallbackInput } | { ok: false; message: string } {
  const name = String(form.name ?? "")
    .replace(/\s+/g, " ")
    .trim();
  if (name.length < 2 || name.length > 80)
    return { ok: false, message: "Escreva o seu nome." };
  const phone = normalizePhone(String(form.phone ?? ""));
  if (!phone)
    return {
      ok: false,
      message: "Escreva um número de telemóvel ou telefone válido.",
    };
  const p = String(form.preferred ?? "any");
  const preferred: CallbackPreferred =
    p === "morning" || p === "afternoon" ? p : "any";
  if (form.consent !== true && form.consent !== "on")
    return {
      ok: false,
      message: "Para lhe ligarmos, confirme que autoriza o contacto.",
    };
  return { ok: true, value: { name, phone, preferred, consent: true } };
}

/** Erros da base de dados (hint) → mensagem para o visitante. */
export function callbackError(hint: string | null | undefined): string {
  switch (hint) {
    case "callback_duplicate":
      return "Já recebemos o seu pedido. Vamos ligar-lhe assim que possível.";
    case "callback_busy":
      return "De momento não conseguimos receber mais pedidos. Ligue-nos, por favor.";
    case "callback_consent":
      return "Para lhe ligarmos, confirme que autoriza o contacto.";
    default:
      return "Não foi possível enviar o pedido. Tente outra vez ou ligue-nos.";
  }
}

/** Ecrã «Hoje»: «há 2 h», «ontem, 18:40»… fica no componente; aqui só o texto das tentativas. */
export function callbackAttemptsText(n: number): string | null {
  if (!n) return null;
  return n === 1 ? "1 tentativa sem resposta" : `${n} tentativas sem resposta`;
}

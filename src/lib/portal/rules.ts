import { passwordProblems } from "@/lib/auth/password";
import { ageOn } from "@/lib/clients/form";
import { normalizePhone } from "@/lib/phone";
import { addDays, isDateKey } from "@/lib/time/lisbon";

/** Mensagens que a base de dados devolve nas funções do portal (já em português). */
const PORTAL_HINTS = new Set([
  "portal_closed",
  "staff_account",
  "email_not_confirmed",
  "too_young",
  "no_client",
  "service_not_online",
  "too_many",
  "slot_unavailable",
  "not_found",
  "not_changeable",
  "too_late",
  "no_show_blocked",
]);

/** Erro da BD → mensagem para o cliente (nunca mostra detalhes técnicos). */
export function portalErrorMessage(
  error: { code?: string; hint?: string | null; message?: string } | null,
): string {
  if (error?.hint && PORTAL_HINTS.has(error.hint) && error.message)
    return error.message;
  if (error?.code === "23P01")
    return "Essa hora já não está livre. Escolha outra.";
  return "Não foi possível concluir. Tente outra vez ou ligue para a clínica.";
}

export type SignUpInput = {
  fullName: string;
  email: string;
  phone: string;
  birthDate: string;
  password: string;
  confirm: string;
  privacy: boolean;
};

export type SignUpErrors = Partial<Record<keyof SignUpInput, string>> & {
  passwordProblems?: string[];
};

export type ParsedSignUp =
  | {
      ok: true;
      fullName: string;
      email: string;
      phone: string | null;
      birthDate: string;
      password: string;
    }
  | { ok: false; errors: SignUpErrors };

/** Validação do "Criar conta" (idade mínima e regras de palavra-passe incluídas). */
export function parseSignUp(
  input: SignUpInput,
  today: string,
  minAge = 16,
): ParsedSignUp {
  const errors: SignUpErrors = {};
  const fullName = input.fullName.trim().replace(/\s+/g, " ");
  if (fullName.length < 2 || fullName.length > 120)
    errors.fullName = "Escreva o seu nome completo.";

  const email = input.email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
    errors.email = "Email inválido.";

  let phone: string | null = null;
  if (input.phone.trim()) {
    phone = normalizePhone(input.phone);
    if (!phone) errors.phone = "Número inválido (ex.: 912 345 678).";
  } else {
    errors.phone =
      "Escreva o seu telemóvel (para a clínica o poder contactar).";
  }

  if (!isDateKey(input.birthDate) || input.birthDate > today)
    errors.birthDate = "Escolha a sua data de nascimento.";
  else if (ageOn(input.birthDate, today) < minAge)
    errors.birthDate = `É preciso ter pelo menos ${minAge} anos para criar conta.`;

  const problems = passwordProblems(input.password);
  if (problems.length) {
    errors.password = "A palavra-passe ainda não cumpre as regras.";
    errors.passwordProblems = problems;
  } else if (input.password !== input.confirm) {
    errors.confirm = "As duas palavras-passe não são iguais.";
  }

  if (!input.privacy)
    errors.privacy = "Tem de ler e aceitar a informação sobre os seus dados.";

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    fullName,
    email,
    phone,
    birthDate: input.birthDate,
    password: input.password,
  };
}

/** Dias que o cliente pode escolher: de hoje até `maxDays` (inclusive). */
export function bookingDays(today: string, maxDays: number): string[] {
  return Array.from({ length: maxDays + 1 }, (_, i) => addDays(today, i));
}

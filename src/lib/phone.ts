/**
 * Normalização de números de telefone para o formato internacional (E.164),
 * ex.: "912 345 678" → "+351912345678".
 *
 * Serve para evitar fichas duplicadas: o mesmo número escrito de formas
 * diferentes tem de dar sempre o mesmo resultado.
 */

const PT_PREFIX = "351";

/** Números portugueses (9 dígitos): fixos começam por 2, móveis por 9. */
const PT_NATIONAL = /^[29]\d{8}$/;

/** Prefixos de rede móvel em Portugal (91, 92, 93, 96). */
const PT_MOBILE = /^\+3519[1236]\d{7}$/;

/** E.164: "+" seguido de 8 a 15 dígitos, sem começar por 0. */
const E164 = /^\+[1-9]\d{7,14}$/;

/**
 * Devolve o número em E.164 ou `null` se não for um número válido.
 * Sem indicativo, assume Portugal.
 */
export function normalizePhone(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed === "") return null;

  // Tira separadores comuns; o que sobra só pode ser um "+" inicial e dígitos.
  const compact = trimmed.replace(/[\s().-]/g, "");
  if (!/^\+?\d+$/.test(compact)) return null;

  const hasPlus = compact.startsWith("+");
  let digits = compact.replace("+", "");

  if (!hasPlus && digits.startsWith("00")) {
    digits = digits.slice(2);
  } else if (!hasPlus) {
    // Número nacional português.
    return PT_NATIONAL.test(digits) ? `+${PT_PREFIX}${digits}` : null;
  }

  if (digits.startsWith(PT_PREFIX)) {
    const national = digits.slice(PT_PREFIX.length);
    return PT_NATIONAL.test(national) ? `+${PT_PREFIX}${national}` : null;
  }

  const e164 = `+${digits}`;
  return E164.test(e164) ? e164 : null;
}

/** Verdadeiro se for um telemóvel português (pode receber SMS/WhatsApp). */
export function isPortugueseMobile(e164: string): boolean {
  return PT_MOBILE.test(e164);
}

/**
 * Telemóvel para mostrar no ecrã: "+351910000001" → "+351 910 000 001" (portugueses);
 * os outros ficam como estão. Guardado sempre em E.164; isto é só a apresentação.
 */
export function formatPhone(e164: string | null | undefined): string | null {
  if (!e164) return null;
  const pt = /^\+351(\d{3})(\d{3})(\d{3})$/.exec(e164);
  return pt ? `+351 ${pt[1]} ${pt[2]} ${pt[3]}` : e164;
}

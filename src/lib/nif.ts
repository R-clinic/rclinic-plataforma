/**
 * Validação do NIF português pelo algarismo de controlo (módulo 11).
 * Apanha a maioria dos erros de escrita (um algarismo trocado ou errado).
 * Não confirma que o NIF existe — isso só a AT sabe.
 */
export function normalizeNif(raw: string): string {
  return raw.replace(/[\s.-]/g, "").replace(/^PT/i, "");
}

export function isValidNif(raw: string): boolean {
  const nif = normalizeNif(raw);
  if (!/^\d{9}$/.test(nif) || nif.startsWith("0")) return false;

  const digits = [...nif].map(Number);
  const sum = digits.slice(0, 8).reduce((acc, d, i) => acc + d * (9 - i), 0);
  const remainder = sum % 11;
  const check = remainder < 2 ? 0 : 11 - remainder;
  return check === digits[8];
}

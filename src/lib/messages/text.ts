/**
 * Texto dos SMS: só caracteres do alfabeto GSM básico (sem acentos), para que cada
 * SMS leve 160 caracteres. Com acentos (ã, ç, é…) só levaria 70 e custaria mais.
 */

// Caracteres seguros (alfabeto GSM 03.38 básico, sem os que contam a dobrar).
const SAFE = /[A-Za-z0-9 @£$¥\n\r!"#%&'()*+,\-./:;<=>?_]/;

/** Tira acentos e troca o que não for seguro por um equivalente simples. */
export function toSmsText(s: string): string {
  const plain = s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[ºª°]/g, "")
    .replace(/[–—]/g, "-")
    .replace(/[“”«»]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/…/g, "...")
    .replace(/\s+/g, " ")
    .trim();
  let out = "";
  for (const ch of plain) out += SAFE.test(ch) ? ch : "";
  return out;
}

/** Quantos SMS conta uma mensagem já em texto GSM (160 num só; 153 por parte se for mais). */
export function smsParts(text: string): number {
  return text.length <= 160 ? 1 : Math.ceil(text.length / 153);
}

/** "+351234000000" → "234 000 000"; números estrangeiros ficam como estão. */
export function displayPhone(e164: string | null | undefined): string | null {
  if (!e164) return null;
  const m = /^\+351(\d{3})(\d{3})(\d{3})$/.exec(e164);
  return m ? `${m[1]} ${m[2]} ${m[3]}` : e164;
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

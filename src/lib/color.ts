/** Cor clara (fundo do cartão) a partir da cor do profissional. */
export function tint(hex: string, amount = 0.86): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return "#eef1f4";
  const n = parseInt(m[1], 16);
  const mix = (c: number) => Math.round(c + (255 - c) * amount);
  const r = mix((n >> 16) & 255);
  const g = mix((n >> 8) & 255);
  const b = mix(n & 255);
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

/** Luminância relativa (WCAG) de uma cor "#rrggbb". */
function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

/** Contraste (WCAG) entre duas cores, de 1 a 21. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Cores sugeridas para os profissionais: bem distintas entre si e escuras o
 * suficiente para a etiqueta (FISIO, PIL…) se ler sobre o fundo claro do cartão.
 */
export const STAFF_COLORS = [
  "#1f5fa8",
  "#2f7d5b",
  "#9b4dca",
  "#b5462f",
  "#0f7b8a",
  "#a8551f",
  "#c2185b",
  "#5b6b1f",
  "#4b4fb8",
  "#7a5230",
  "#00796b",
  "#8a2a5c",
] as const;

/** Cor aceitável para a agenda: formato certo e contraste ≥ 3 com o fundo do cartão. */
export function isUsableStaffColor(hex: string): boolean {
  return /^#[0-9a-f]{6}$/.test(hex) && contrastRatio(hex, tint(hex)) >= 3;
}

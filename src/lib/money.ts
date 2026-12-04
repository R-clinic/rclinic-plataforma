/**
 * Dinheiro guarda-se SEMPRE em cêntimos (número inteiro) para evitar erros de
 * arredondamento (0,1 + 0,2 ≠ 0,3 em vírgula flutuante).
 */

const eur = new Intl.NumberFormat("pt-PT", {
  style: "currency",
  currency: "EUR",
});

/** 1250 → "12,50 €" */
export function formatEuros(cents: number): string {
  if (!Number.isInteger(cents)) {
    throw new TypeError(`Valor em cêntimos tem de ser inteiro: ${cents}`);
  }
  return eur.format(cents / 100);
}

/** "12,50" | "12.5" | "12" → 1250. Devolve null se o texto não for um valor válido. */
export function parseEurosToCents(input: string): number | null {
  const s = input.trim().replace(/\s|€/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [units, decimals = ""] = s.split(".");
  return Number(units) * 100 + Number(decimals.padEnd(2, "0"));
}

/** 1250 → "12,50" (para pôr num campo de texto). */
export function formatCentsInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

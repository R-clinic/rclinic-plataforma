// Fecho de caixa do dia: contas e textos (a BD decide e guarda; isto só mostra e pré-calcula).
import { formatEuros } from "@/lib/money";
import { ANY_METHOD_LABEL, type AnyPaymentMethod } from "@/lib/pilates/labels";

export type ClosingRow = {
  id: string;
  opening: number;
  cash_in: number;
  counted: number;
  kept: number;
  difference: number;
  reason: string | null;
  by: string | null;
  at: string;
};

export type RecentClosing = {
  day: string;
  difference: number;
  counted: number;
  by: string | null;
  changed: boolean;
};

export type ClosingInfo = {
  day: string;
  totals: { method: string; label: string; cents: number }[];
  cashIn: number;
  suggestedOpening: number;
  closings: ClosingRow[];
  recent: RecentClosing[];
};

const METHOD_ORDER = [
  "cash",
  "mbway",
  "card",
  "transfer",
  "mb_reference",
  "other",
];

const int = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) ? Math.round(v) : 0;

/** Lê a resposta de `cash_closing_info` sem confiar na forma. */
export function parseClosingInfo(raw: unknown): ClosingInfo | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const totalsObj = (
    r.totals && typeof r.totals === "object" ? r.totals : {}
  ) as Record<string, unknown>;
  const totals = Object.entries(totalsObj)
    .map(([method, cents]) => ({
      method,
      label: ANY_METHOD_LABEL[method as AnyPaymentMethod] ?? method,
      cents: int(cents),
    }))
    .sort((a, b) => {
      const ia = METHOD_ORDER.indexOf(a.method);
      const ib = METHOD_ORDER.indexOf(b.method);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
  const arr = (v: unknown) =>
    (Array.isArray(v) ? v : []) as Record<string, unknown>[];
  const str = (v: unknown) => (typeof v === "string" ? v : null);
  return {
    day: str(r.day) ?? "",
    totals,
    cashIn: int(r.cash_in),
    suggestedOpening: int(r.suggested_opening),
    closings: arr(r.closings).map((c) => ({
      id: str(c.id) ?? "",
      opening: int(c.opening),
      cash_in: int(c.cash_in),
      counted: int(c.counted),
      kept: int(c.kept),
      difference: int(c.difference),
      reason: str(c.reason),
      by: str(c.by),
      at: str(c.at) ?? "",
    })),
    recent: arr(r.recent).map((c) => ({
      day: str(c.day) ?? "",
      difference: int(c.difference),
      counted: int(c.counted),
      by: str(c.by),
      changed: c.changed === true,
    })),
  };
}

/** Dinheiro que devia estar na gaveta. */
export const expectedCash = (opening: number, cashIn: number) =>
  opening + cashIn;

/** «Certo», «Sobram 5,00 €» ou «Faltam 5,00 €». */
export function differenceText(diff: number) {
  if (diff === 0) return "Certo";
  return diff > 0
    ? `Sobram ${formatEuros(diff)}`
    : `Faltam ${formatEuros(-diff)}`;
}

export type DiffTone = "ok" | "over" | "short";
export const differenceTone = (diff: number): DiffTone =>
  diff === 0 ? "ok" : diff > 0 ? "over" : "short";

/** Notas e moedas em euros (cêntimos), para contar a gaveta. */
export const DENOMINATIONS = [
  50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5, 2, 1,
] as const;

export function denominationLabel(cents: number) {
  return cents >= 100 ? `${cents / 100} €` : `${cents} cênt.`;
}

/** Soma da contagem (quantidades inválidas contam 0). */
export function sumDenominations(
  counts: Partial<Record<number, string | number>>,
) {
  let total = 0;
  for (const d of DENOMINATIONS) {
    const raw = counts[d];
    const n =
      typeof raw === "number" ? raw : Number(String(raw ?? "").trim() || 0);
    if (Number.isInteger(n) && n > 0 && n <= 100000) total += n * d;
  }
  return total;
}

export const CLOSING_HINTS: Record<string, string> = {
  cash_close_reason:
    "Há uma diferença: escreva o motivo (pelo menos 3 letras).",
  cash_close_kept: "Não pode ficar na caixa mais do que o dinheiro contado.",
  cash_close_day: "Só se fecha a caixa de hoje ou de dias passados.",
  cash_close_amount: "Valores inválidos.",
};

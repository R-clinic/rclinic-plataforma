import type { InvoiceState } from "./labels";

export type CashTotalRow = {
  method: string;
  state: Exclude<InvoiceState, "voided">;
  count: number;
  amount_cents: number;
};

/** Totais da caixa: por forma de pagamento, por estado da fatura, e geral. */
export function cashTotals(rows: CashTotalRow[]) {
  const byMethod: Record<string, number> = {};
  const byState: Record<"pending" | "nif" | "final", number> = {
    pending: 0,
    nif: 0,
    final: 0,
  };
  let total = 0;
  let count = 0;
  for (const r of rows) {
    const v = Number(r.amount_cents);
    byMethod[r.method] = (byMethod[r.method] ?? 0) + v;
    byState[r.state] += v;
    total += v;
    count += r.count;
  }
  return { byMethod, byState, total, count };
}

/**
 * Dias úteis (seg–sex) desde o pagamento até hoje. Os feriados não contam como
 * exceção (fica do lado seguro: avisa mais cedo, nunca mais tarde).
 */
export function businessDaysSince(fromKey: string, todayKey: string) {
  if (todayKey <= fromKey) return 0;
  let n = 0;
  const d = new Date(`${fromKey}T12:00:00Z`);
  const end = new Date(`${todayKey}T12:00:00Z`);
  while (d < end) {
    d.setUTCDate(d.getUTCDate() + 1);
    const w = d.getUTCDay();
    if (w !== 0 && w !== 6) n++;
  }
  return n;
}

/** Aviso a partir deste número de dias úteis sem fatura (dúvida n.º 28). */
export const INVOICE_WARN_BUSINESS_DAYS = 5;

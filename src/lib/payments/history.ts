/**
 * Área de cliente: pagamentos feitos e a fatura-recibo de cada um (`portal_payment_history`).
 */
import { ANY_METHOD_LABEL, type AnyPaymentMethod } from "@/lib/pilates/labels";
import { formatMonth } from "@/lib/time/lisbon";

export type HistoryRow = {
  payment_id: string;
  paid_on: string;
  amount_cents: number;
  method: AnyPaymentMethod;
  kind: string;
  label: string;
  period_month: string | null;
  invoice_id: string | null;
  invoice_number: string | null;
  invoice_pdf: boolean;
};

export type HistoryItem = {
  id: string;
  paidOn: string;
  amountCents: number;
  what: string;
  method: string;
  invoice:
    | { state: "pdf"; number: string; href: string }
    | { state: "number"; number: string }
    | { state: "pending" };
};

/** O que se pagou: a mensalidade leva o mês («Pilates 1× por semana · janeiro de 2027»). */
export function historyWhat(
  r: Pick<HistoryRow, "label" | "period_month">,
): string {
  return r.period_month
    ? `${r.label} · ${formatMonth(r.period_month)}`
    : r.label;
}

export function historyItem(r: HistoryRow): HistoryItem {
  return {
    id: r.payment_id,
    paidOn: r.paid_on,
    amountCents: r.amount_cents,
    what: historyWhat(r),
    method: ANY_METHOD_LABEL[r.method] ?? "Outro",
    invoice:
      r.invoice_id && r.invoice_number && r.invoice_pdf
        ? {
            state: "pdf",
            number: r.invoice_number,
            href: `/cliente/pagamentos/fatura/${r.invoice_id}`,
          }
        : r.invoice_number
          ? { state: "number", number: r.invoice_number }
          : { state: "pending" },
  };
}

/** Texto curto da fatura, para quem não pode descarregar. */
export function invoiceText(inv: HistoryItem["invoice"]): string {
  if (inv.state === "pending") return "Fatura-recibo ainda por emitir";
  if (inv.state === "number")
    return `Fatura-recibo ${inv.number} · peça uma cópia na receção`;
  return `Fatura-recibo ${inv.number}`;
}

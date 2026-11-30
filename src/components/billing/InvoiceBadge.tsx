import { INVOICE_STATE_LABEL, type InvoiceState } from "@/lib/billing/labels";

const STYLE: Record<InvoiceState, string> = {
  pending: "bg-[#fff4dd] text-[#5c3a00]",
  nif: "bg-[#e8f4ee] text-[#1f5139]",
  final: "bg-[#e8f0f8] text-[#083050]",
  voided: "bg-[#f1f3f6] text-[#4a5b6b] line-through",
};

/** Estado da fatura (texto, nunca só cor). */
export function InvoiceBadge({ state }: { state: InvoiceState }) {
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${STYLE[state]}`}
    >
      {INVOICE_STATE_LABEL[state]}
    </span>
  );
}

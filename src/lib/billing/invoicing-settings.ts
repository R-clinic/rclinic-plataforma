/**
 * Definições da faturação no Moloni: validação do formulário (Definições → Faturação).
 */
import { parseEurosToCents } from "@/lib/money";
import {
  ANY_METHOD_LABEL as METHOD_LABEL,
  type AnyPaymentMethod as PaymentMethod,
} from "@/lib/pilates/labels";
import { PRODUCT_GROUPS, type ProductGroup } from "./invoice-build";

/** Inclui a referência Multibanco (pagamentos online), que também precisa do id do Moloni. */
export const PAYMENT_METHODS = Object.keys(METHOD_LABEL) as PaymentMethod[];

export type InvoicingForm = {
  enabled: boolean;
  autoIssue: boolean;
  sendEmail: boolean;
  companyId: string;
  documentSetId: string;
  maturityDateId: string;
  exemptionReason: string;
  methods: Partial<Record<PaymentMethod, string>>;
  products: Partial<Record<ProductGroup, string>>;
  finalConsumerMax: string;
};

export type InvoicingRow = {
  moloni_enabled: boolean;
  auto_issue: boolean;
  send_email: boolean;
  company_id: number | null;
  document_set_id: number | null;
  maturity_date_id: number | null;
  exemption_reason: string;
  payment_method_ids: Record<string, number>;
  product_refs: Record<string, string>;
  final_consumer_max_cents: number;
};

function optionalId(v: string | undefined): number | null | false {
  const s = String(v ?? "").trim();
  if (!s) return null;
  if (!/^\d{1,9}$/.test(s) || Number(s) < 1) return false;
  return Number(s);
}

export function parseInvoicingForm(
  f: InvoicingForm,
): { ok: true; row: InvoicingRow } | { ok: false; message: string } {
  const company = optionalId(f.companyId);
  const set = optionalId(f.documentSetId);
  const maturity = optionalId(f.maturityDateId);
  if (company === false || set === false || maturity === false)
    return { ok: false, message: "Escolhe a empresa, a série e o prazo." };

  const exemption = String(f.exemptionReason ?? "")
    .trim()
    .toUpperCase();
  if (!/^M\d{2}$/.test(exemption))
    return {
      ok: false,
      message: "O motivo de isenção é um código como M07.",
    };

  const methods: Record<string, number> = {};
  for (const m of PAYMENT_METHODS) {
    const id = optionalId(f.methods?.[m]);
    if (id === false)
      return {
        ok: false,
        message: `Forma de pagamento inválida: ${METHOD_LABEL[m]}.`,
      };
    if (id) methods[m] = id;
  }

  const products: Record<string, string> = {};
  for (const g of PRODUCT_GROUPS) {
    const ref = String(f.products?.[g] ?? "").trim();
    if (!ref || ref.length > 60)
      return {
        ok: false,
        message: "Escreve a referência de cada artigo (até 60 caracteres).",
      };
    products[g] = ref;
  }

  const max = parseEurosToCents(String(f.finalConsumerMax ?? ""));
  if (max === null || max < 100 || max > 10_000_000)
    return {
      ok: false,
      message: "Limite do consumidor final em euros (ex.: 1000,00).",
    };

  return {
    ok: true,
    row: {
      moloni_enabled: Boolean(f.enabled),
      auto_issue: Boolean(f.autoIssue),
      send_email: Boolean(f.sendEmail),
      company_id: company,
      document_set_id: set,
      maturity_date_id: maturity,
      exemption_reason: exemption,
      payment_method_ids: methods,
      product_refs: products,
      final_consumer_max_cents: max,
    },
  };
}

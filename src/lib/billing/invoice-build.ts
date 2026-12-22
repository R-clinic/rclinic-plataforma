/**
 * Montagem da fatura-recibo do Moloni a partir de uma emissão da fila. Regras puras
 * (sem rede), testadas em invoice-build.test.ts.
 *
 * Regras (contabilista, 2026-11-28): sempre fatura-recibo; todos os serviços isentos de
 * IVA pelo artigo 9.º do CIVA (motivo nas definições, por omissão M07); uma linha por
 * pagamento, com o nome do que se pagou; pagamentos agrupados por forma de pagamento.
 */
import { paymentItemLabel } from "@/lib/pilates/products";

export type InvoiceLine = {
  payment_id: string;
  kind: string;
  amount_cents: number;
  method: string;
  paid_on: string;
  period_month: string | null;
  description: string | null;
  /** Produtos: taxa de IVA (6/13/23) ou, se isento, o código do motivo (M07…). */
  vat_percent?: number | null;
  exemption_code?: string | null;
};

export type InvoiceJob = {
  id: string;
  attempts: number;
  nif: string | null;
  total_cents: number;
  /** print = imprime-se na receção; email = envia-se; null = segue send_email. */
  delivery?: "print" | "email" | null;
  client: {
    name: string;
    address: string | null;
    postal_code: string | null;
    city: string | null;
    email: string | null;
  };
  lines: InvoiceLine[];
  /**
   * Fatura para o seguro: uma linha por código da credencial (quantidade = sessões),
   * calculada na BD (`invoice_request_codes`). Vazio/null = uma linha por pagamento.
   */
  code_lines?: CodeLine[] | null;
};

export type CodeLine = {
  code: string;
  label: string;
  qty: number;
  unit_cents: number;
};

export type InvoicingSettings = {
  moloni_enabled: boolean;
  auto_issue: boolean;
  company_id: number | null;
  document_set_id: number | null;
  maturity_date_id: number | null;
  exemption_reason: string;
  payment_method_ids: Record<string, number>;
  product_refs: Record<string, string>;
  send_email: boolean;
  final_consumer_max_cents: number;
};

/** NIF genérico do consumidor final (AT). */
export const FINAL_CONSUMER_VAT = "999999990";

export type ProductGroup =
  "appointment" | "pack" | "pilates" | "product" | "other";

export const PRODUCT_GROUP_LABEL: Record<ProductGroup, string> = {
  appointment: "Consultas e sessões",
  pack: "Packs",
  pilates: "Pilates",
  product: "Produtos",
  other: "Outros",
};

export const PRODUCT_GROUPS = Object.keys(
  PRODUCT_GROUP_LABEL,
) as ProductGroup[];

const FALLBACK_NAME: Record<ProductGroup, string> = {
  appointment: "Consulta",
  pack: "Pack de sessões",
  pilates: "Pilates",
  product: "Produto",
  other: "Serviço",
};

export function productGroup(kind: string): ProductGroup {
  if (
    kind === "appointment" ||
    kind === "pack" ||
    kind === "product" ||
    kind === "other"
  )
    return kind;
  if (kind.startsWith("pilates")) return "pilates";
  return "other";
}

/** Nome da linha na fatura (com o mês, nas mensalidades). */
export function lineName(l: InvoiceLine): string {
  const group = productGroup(l.kind);
  const base = (l.description ?? "").trim() || FALLBACK_NAME[group];
  const name =
    group === "pilates"
      ? paymentItemLabel(
          { item_name: base, period_month: l.period_month },
          base,
        )
      : base;
  return name.slice(0, 200);
}

/** Erro de configuração: não adianta tentar outra vez até alguém mudar as definições. */
export class InvoiceConfigError extends Error {}

/** Valor em euros com 2 casas, como número (o Moloni recebe float). */
export function euros(cents: number): number {
  return Math.round(cents) / 100;
}

/** Referência interna na fatura (para não emitir duas vezes ao repetir). */
export function ourReference(jobId: string): string {
  return `RC-${jobId.replace(/-/g, "").slice(0, 12)}`;
}

export function buildInvoiceReceipt(input: {
  job: InvoiceJob;
  settings: InvoicingSettings;
  customerId: number;
  productIds: Partial<Record<ProductGroup, number>>;
  today: string;
}) {
  const { job, settings, customerId, productIds, today } = input;
  if (!settings.company_id || !settings.document_set_id)
    throw new InvoiceConfigError(
      "Falta escolher a empresa e a série nas Definições → Faturação.",
    );
  if (!job.lines.length)
    throw new InvoiceConfigError("A emissão não tem pagamentos.");

  const codeLines = job.code_lines ?? [];
  if (codeLines.length) {
    const sum = codeLines.reduce((t, c) => t + c.qty * c.unit_cents, 0);
    const paid = job.lines.reduce((t, l) => t + l.amount_cents, 0);
    if (sum !== paid)
      throw new InvoiceConfigError(
        "As linhas dos códigos não dão o total pago: volta a pedir a fatura.",
      );
  }
  const codeGroup = productIds.appointment
    ? "appointment"
    : productGroup(job.lines[0].kind);
  const products = codeLines.length
    ? codeLines.map((c, i) => {
        const productId = productIds[codeGroup];
        if (!productId)
          throw new InvoiceConfigError(
            `Falta o artigo de «${PRODUCT_GROUP_LABEL[codeGroup]}» no Moloni (referência ${settings.product_refs[codeGroup] ?? "?"}).`,
          );
        return {
          product_id: productId,
          name: `${c.code} - ${c.label}`.slice(0, 200),
          qty: c.qty,
          price: euros(c.unit_cents),
          discount: 0,
          order: i + 1,
          exemption_reason: settings.exemption_reason,
          taxes: [] as never[],
        };
      })
    : job.lines.map((l, i) => {
        const group = productGroup(l.kind);
        const productId = productIds[group];
        if (!productId)
          throw new InvoiceConfigError(
            `Falta o artigo de «${PRODUCT_GROUP_LABEL[group]}» no Moloni (referência ${settings.product_refs[group] ?? "?"}).`,
          );
        // Produtos com IVA: a plataforma ainda não manda taxas ao Moloni (dúvida 35 ao
        // contabilista). Fica «Por faturar» e a fatura regista-se à mão.
        if (l.vat_percent)
          throw new InvoiceConfigError(
            `«${lineName(l)}» tem IVA de ${l.vat_percent} %: a fatura com IVA ainda não sai pela plataforma (falta a resposta do contabilista). Emite-a no Moloni e usa «Registar fatura».`,
          );
        return {
          product_id: productId,
          name: lineName(l),
          qty: 1,
          price: euros(l.amount_cents),
          discount: 0,
          order: i + 1,
          exemption_reason: l.exemption_code || settings.exemption_reason,
          taxes: [] as never[],
        };
      });

  const byMethod = new Map<string, { cents: number; date: string }>();
  for (const l of job.lines) {
    const cur = byMethod.get(l.method);
    byMethod.set(l.method, {
      cents: (cur?.cents ?? 0) + l.amount_cents,
      date: !cur || l.paid_on > cur.date ? l.paid_on : cur.date,
    });
  }
  const payments = [...byMethod].map(([method, v]) => {
    const id = settings.payment_method_ids[method];
    if (!id)
      throw new InvoiceConfigError(
        `Falta ligar a forma de pagamento «${method}» a uma do Moloni (Definições → Faturação).`,
      );
    return {
      payment_method_id: id,
      date: `${v.date} 12:00:00`,
      value: euros(v.cents),
    };
  });

  return {
    company_id: settings.company_id,
    date: today,
    expiration_date: today,
    document_set_id: settings.document_set_id,
    customer_id: customerId,
    our_reference: ourReference(job.id),
    products,
    payments,
    status: 1,
  };
}

/** "FR 2026/15" a partir da resposta do getOne. */
export function documentNumber(doc: {
  number?: number | string | null;
  document_set?: { name?: string | null } | null;
  document_type?: { saft_code?: string | null } | null;
}): string | null {
  if (doc.number === undefined || doc.number === null || doc.number === "")
    return null;
  const type = doc.document_type?.saft_code?.trim() || "FR";
  const set = doc.document_set?.name?.trim();
  return set ? `${type} ${set}/${doc.number}` : `${type} ${doc.number}`;
}

/** Código postal português válido (o Moloni recusa outros quando o país é Portugal). */
export function validPostalCode(v: string | null): string | null {
  const s = (v ?? "").trim();
  return /^\d{4}-\d{3}$/.test(s) ? s : null;
}

/** Vai por email? A escolha da venda (imprimir/email) manda; sem escolha, a definição. */
export function sendByEmail(
  job: Pick<InvoiceJob, "delivery">,
  sendEmailSetting: boolean,
): boolean {
  if (job.delivery === "print") return false;
  if (job.delivery === "email") return true;
  return sendEmailSetting;
}

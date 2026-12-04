/**
 * Emitir uma fatura-recibo no Moloni para uma emissão da fila. Recebe o cliente da API
 * (nos testes, um falso), por isso não depende da rede nem das variáveis.
 */
import {
  buildInvoiceReceipt,
  documentNumber,
  FINAL_CONSUMER_VAT,
  InvoiceConfigError,
  ourReference,
  type InvoiceJob,
  type InvoicingSettings,
  type ProductGroup,
  productGroup,
  validPostalCode,
} from "./invoice-build";
import { describeMoloniError, MoloniError, type MoloniClient } from "./moloni";

export type IssueResult =
  | {
      status: "issued";
      number: string;
      documentId: number;
      issuedOn: string;
    }
  | { status: "failed"; error: string; retry: boolean };

type Found = { customer_id?: number; product_id?: number }[];

/** Artigos por referência, guardados enquanto o processo vive. */
export type ProductCache = Map<string, number>;

async function customerId(
  m: MoloniClient,
  job: InvoiceJob,
  s: InvoicingSettings,
): Promise<number> {
  const vat = job.nif ?? FINAL_CONSUMER_VAT;
  const found = await m.call<Found>("customers/getByVat", {
    company_id: s.company_id,
    vat,
  });
  const id = Array.isArray(found) ? found[0]?.customer_id : undefined;
  if (id) return id;
  if (!job.nif)
    throw new InvoiceConfigError(
      `Falta o cliente «Consumidor final» (NIF ${FINAL_CONSUMER_VAT}) no Moloni.`,
    );
  if (!s.maturity_date_id)
    throw new InvoiceConfigError(
      "Falta escolher o prazo de vencimento nas Definições → Faturação.",
    );
  const anyMethod =
    s.payment_method_ids.cash ?? Object.values(s.payment_method_ids)[0];
  const created = await m.call<{ valid?: number; customer_id?: number }>(
    "customers/insert",
    {
      company_id: s.company_id,
      vat: job.nif,
      number: job.nif,
      name: job.client.name.slice(0, 100),
      language_id: 1, // Português
      address: job.client.address ?? "Desconhecido",
      zip_code: validPostalCode(job.client.postal_code) ?? "",
      city: job.client.city ?? "Desconhecido",
      country_id: 1, // Portugal
      email: job.client.email ?? "",
      maturity_date_id: s.maturity_date_id,
      payment_method_id: anyMethod ?? 0,
      copies: [],
    },
  );
  if (!created?.customer_id)
    throw new MoloniError(describeMoloniError(created), false);
  return created.customer_id;
}

async function productIds(
  m: MoloniClient,
  job: InvoiceJob,
  s: InvoicingSettings,
  cache: ProductCache,
): Promise<Partial<Record<ProductGroup, number>>> {
  const out: Partial<Record<ProductGroup, number>> = {};
  for (const g of new Set(job.lines.map((l) => productGroup(l.kind)))) {
    const ref = (s.product_refs[g] ?? "").trim();
    if (!ref) continue;
    const key = `${s.company_id}:${ref}`;
    let id = cache.get(key);
    if (!id) {
      const found = await m.call<Found>("products/getByReference", {
        company_id: s.company_id,
        reference: ref,
        exact: 1,
      });
      id = Array.isArray(found) ? found[0]?.product_id : undefined;
      if (id) cache.set(key, id);
    }
    if (id) out[g] = id;
  }
  return out;
}

type DocOne = {
  document_id?: number;
  number?: number;
  document_set?: { name?: string };
  document_type?: { saft_code?: string };
};

export async function issueInvoice(
  m: MoloniClient,
  job: InvoiceJob,
  s: InvoicingSettings,
  today: string,
  cache: ProductCache = new Map(),
): Promise<IssueResult> {
  try {
    // Ao repetir, a fatura pode já ter sido emitida (resposta perdida): procurar primeiro.
    if (job.attempts > 1) {
      const prev = await m.call<DocOne>("invoiceReceipts/getOne", {
        company_id: s.company_id,
        our_reference: ourReference(job.id),
      });
      const number = prev?.document_id ? documentNumber(prev) : null;
      if (prev?.document_id && number)
        return {
          status: "issued",
          number,
          documentId: prev.document_id,
          issuedOn: today,
        };
    }
    const body = buildInvoiceReceipt({
      job,
      settings: s,
      customerId: await customerId(m, job, s),
      productIds: await productIds(m, job, s, cache),
      today,
    });
    const res = await m.call<{ valid?: number; document_id?: number }>(
      "invoiceReceipts/insert",
      body,
    );
    if (!res?.valid || !res.document_id)
      return {
        status: "failed",
        error: describeMoloniError(res),
        retry: false,
      };
    const doc = await m.call<DocOne>("invoiceReceipts/getOne", {
      company_id: s.company_id,
      document_id: res.document_id,
    });
    return {
      status: "issued",
      number: documentNumber(doc) ?? `FR ${res.document_id}`,
      documentId: res.document_id,
      issuedOn: today,
    };
  } catch (e) {
    if (e instanceof InvoiceConfigError)
      return { status: "failed", error: e.message, retry: false };
    if (e instanceof MoloniError)
      return { status: "failed", error: e.message, retry: e.retry };
    return {
      status: "failed",
      error: "Erro inesperado ao emitir a fatura.",
      retry: true,
    };
  }
}

/** Link (temporário) para descarregar o PDF da fatura. */
export async function invoicePdfUrl(
  m: MoloniClient,
  companyId: number,
  documentId: number,
): Promise<string | null> {
  const r = await m.call<{ url?: string }>("documents/getPDFLink", {
    company_id: companyId,
    document_id: documentId,
    signed: 1,
  });
  return typeof r?.url === "string" && /^https:\/\//.test(r.url) ? r.url : null;
}

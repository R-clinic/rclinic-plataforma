import "server-only";
import { providersFromEnv } from "@/lib/messages/providers";
import { escapeHtml } from "@/lib/messages/text";
import { formatEuros } from "@/lib/money";
import { createAdminClient } from "@/lib/supabase/admin";
import { dateKeyOf } from "@/lib/time/lisbon";
import {
  sendByEmail,
  type InvoiceJob,
  type InvoicingSettings,
} from "./invoice-build";
import {
  invoicePdfUrl,
  issueInvoice,
  type ProductCache,
} from "./invoice-issue";
import { moloniFromEnv, type MoloniClient } from "./moloni";

export type ProcessResult = {
  issued: number;
  test: number;
  failed: number;
  /** Resultado de cada emissão (para mostrar logo à receção). */
  jobs: { id: string; status: string; number?: string; error?: string }[];
};

const productCache: ProductCache = new Map();

export const TEST_MODE_MESSAGE =
  "Modo de teste: faltam as chaves do Moloni, nada foi emitido.";

/**
 * Emite as faturas que estão na fila (ou só `jobId`). Corre logo a seguir a registar um
 * pagamento / carregar em "Emitir no Moloni", e na rota /api/faturas/processar (tarefa
 * automática, para repetir as que falharam). Usa a chave secreta: só no servidor.
 * Devolve null sem a chave secreta do Supabase.
 */
export async function processInvoiceJobs(
  opts: { limit?: number; jobId?: string } = {},
): Promise<ProcessResult | null> {
  const db = createAdminClient();
  if (!db) return null;
  const out: ProcessResult = { issued: 0, test: 0, failed: 0, jobs: [] };
  const { data, error } = await db.rpc("invoice_jobs_claim", {
    p_limit: opts.limit ?? 10,
    p_job: opts.jobId ?? (null as unknown as string),
  });
  if (error) throw new Error(`Erro ao ler a fila de faturas: ${error.code}`);
  const claim = data as unknown as {
    settings: InvoicingSettings | null;
    jobs: InvoiceJob[];
  };
  if (!claim?.jobs?.length || !claim.settings) return out;
  const s = claim.settings;
  const moloni = moloniFromEnv();
  const today = dateKeyOf(new Date());

  for (const job of claim.jobs) {
    const mark = (p: {
      status: "issued" | "test" | "failed";
      number?: string;
      documentId?: number;
      error?: string;
      retry?: boolean;
    }) =>
      db.rpc("invoice_jobs_mark", {
        p_job: job.id,
        p_status: p.status,
        p_number: (p.number ?? null) as unknown as string,
        p_issued_on: (p.status === "issued"
          ? today
          : null) as unknown as string,
        p_document_id: (p.documentId ?? null) as unknown as number,
        p_error: (p.error ?? null) as unknown as string,
        p_retry: p.retry ?? true,
      });

    if (!s.moloni_enabled) {
      await mark({
        status: "failed",
        error: "A faturação no Moloni foi desligada.",
        retry: false,
      });
      out.failed++;
      out.jobs.push({
        id: job.id,
        status: "failed",
        error: "Faturação desligada.",
      });
      continue;
    }
    if (!moloni) {
      await mark({ status: "test", error: TEST_MODE_MESSAGE });
      out.test++;
      out.jobs.push({ id: job.id, status: "test" });
      continue;
    }

    const r = await issueInvoice(moloni, job, s, today, productCache);
    if (r.status === "issued") {
      const { error: e } = await mark({
        status: "issued",
        number: r.number,
        documentId: r.documentId,
      });
      if (e) {
        // A fatura existe no Moloni mas não ficou registada aqui: a próxima tentativa
        // encontra-a pela referência e regista-a.
        out.failed++;
        out.jobs.push({
          id: job.id,
          status: "failed",
          error: "Emitida, mas não ficou registada.",
        });
        continue;
      }
      out.issued++;
      out.jobs.push({ id: job.id, status: "issued", number: r.number });
      if (sendByEmail(job, s.send_email) && job.client.email && s.company_id)
        await emailInvoice(moloni, job, s.company_id, r, db);
    } else {
      await mark({ status: "failed", error: r.error, retry: r.retry });
      out.failed++;
      out.jobs.push({ id: job.id, status: "failed", error: r.error });
    }
  }
  return out;
}

/** Envia a fatura-recibo (PDF em anexo) ao cliente. Texto sem serviços nem dados de saúde. */
async function emailInvoice(
  moloni: MoloniClient,
  job: InvoiceJob,
  companyId: number,
  r: { number: string; documentId: number },
  db: NonNullable<ReturnType<typeof createAdminClient>>,
) {
  let error: string | null = null;
  try {
    const url = await invoicePdfUrl(moloni, companyId, r.documentId);
    if (!url) throw new Error("Sem link do PDF.");
    const pdf = await fetch(url, {
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
    if (!pdf.ok) throw new Error(`PDF ${pdf.status}`);
    const content = Buffer.from(await pdf.arrayBuffer()).toString("base64");
    const first = job.client.name.trim().split(/\s+/)[0] ?? "";
    const total = formatEuros(job.total_cents);
    const text = [
      first ? `Olá ${first},` : "Olá,",
      "",
      `Segue em anexo a fatura-recibo ${r.number}, no valor de ${total}.`,
      "",
      "Obrigado,",
      "Rclinic",
    ].join("\n");
    const res = await providersFromEnv().email.send({
      to: job.client.email!,
      subject: `Fatura-recibo ${r.number} — Rclinic`,
      text,
      html: `<p>${escapeHtml(first ? `Olá ${first},` : "Olá,")}</p><p>Segue em anexo a fatura-recibo <strong>${escapeHtml(r.number)}</strong>, no valor de ${escapeHtml(total)}.</p><p>Obrigado,<br>Rclinic</p>`,
      attachments: [
        {
          name: `Fatura-recibo ${r.number.replace(/[/\\]/g, "-")}.pdf`,
          contentBase64: content,
        },
      ],
    });
    if (!res.ok) error = res.error;
  } catch (e) {
    error = e instanceof Error ? e.message.slice(0, 200) : "erro";
  }
  await db.rpc("invoice_job_emailed", {
    p_job: job.id,
    p_error: error as unknown as string,
  });
}

export type MoloniOptions = {
  companies: { id: number; name: string }[];
  documentSets: { id: number; name: string }[];
  paymentMethods: { id: number; name: string }[];
  maturityDates: { id: number; name: string }[];
};

/**
 * Listas do Moloni para as Definições (empresa, séries, formas de pagamento, prazos).
 * null = modo de teste (sem chaves); { error } se o Moloni recusar.
 */
export async function loadMoloniOptions(
  companyId: number | null,
): Promise<MoloniOptions | { error: string } | null> {
  const m = moloniFromEnv();
  if (!m) return null;
  try {
    const companies =
      await m.call<{ company_id: number; name: string }[]>("companies/getAll");
    const list = Array.isArray(companies) ? companies : [];
    const cid =
      companyId ?? (list.length === 1 ? list[0].company_id : null) ?? null;
    const opts: MoloniOptions = {
      companies: list.map((c) => ({ id: c.company_id, name: c.name })),
      documentSets: [],
      paymentMethods: [],
      maturityDates: [],
    };
    if (!cid) return opts;
    const [sets, methods, dates] = await Promise.all([
      m.call<{ document_set_id: number; name: string }[]>(
        "documentSets/getAll",
        { company_id: cid },
      ),
      m.call<{ payment_method_id: number; name: string }[]>(
        "paymentMethods/getAll",
        { company_id: cid },
      ),
      m.call<{ maturity_date_id: number; name: string }[]>(
        "maturityDates/getAll",
        { company_id: cid },
      ),
    ]);
    opts.documentSets = (Array.isArray(sets) ? sets : []).map((x) => ({
      id: x.document_set_id,
      name: x.name,
    }));
    opts.paymentMethods = (Array.isArray(methods) ? methods : []).map((x) => ({
      id: x.payment_method_id,
      name: x.name,
    }));
    opts.maturityDates = (Array.isArray(dates) ? dates : []).map((x) => ({
      id: x.maturity_date_id,
      name: x.name,
    }));
    return opts;
  } catch (e) {
    return {
      error: e instanceof Error ? e.message : "Erro ao ligar ao Moloni.",
    };
  }
}

/** Link do PDF de uma fatura emitida pela app (null em modo de teste ou sem permissão). */
export async function moloniPdfLink(
  companyId: number,
  documentId: number,
): Promise<string | null> {
  const m = moloniFromEnv();
  if (!m) return null;
  try {
    return await invoicePdfUrl(m, companyId, documentId);
  } catch {
    return null;
  }
}

export function moloniConfigured(): boolean {
  return moloniFromEnv() !== null;
}

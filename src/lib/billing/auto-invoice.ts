import "server-only";
import { processInvoiceJobs, type ProcessResult } from "./invoicing";

/** Frase curta para a receção sobre o resultado das emissões no Moloni. */
export function invoiceResultNote(r: ProcessResult | null): string | null {
  if (!r || !r.jobs.length) return null;
  const issued = r.jobs.filter((j) => j.status === "issued");
  if (issued.length)
    return issued.length === 1
      ? `Fatura-recibo ${issued[0].number} emitida no Moloni.`
      : `${issued.length} faturas-recibo emitidas no Moloni.`;
  if (r.test)
    return "Modo de teste: a fatura não foi emitida (faltam as chaves do Moloni); fica «Por faturar».";
  const err = r.jobs.find((j) => j.error)?.error;
  return `O Moloni não emitiu a fatura${err ? ` (${err})` : ""}. Vê na Caixa.`;
}

/**
 * Depois de registar pagamentos: se a emissão automática estiver ligada, a BD já pôs a
 * fatura na fila; emite-se logo. Nunca falha o registo do pagamento (o que não sair agora
 * sai na tarefa automática).
 */
export async function issueQueuedInvoices(): Promise<string | null> {
  try {
    return invoiceResultNote(await processInvoiceJobs({ limit: 5 }));
  } catch {
    return null;
  }
}

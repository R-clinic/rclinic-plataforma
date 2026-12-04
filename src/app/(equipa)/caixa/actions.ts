"use server";

import { refresh } from "next/cache";
import { isUuid } from "@/lib/agenda/booking";
import {
  invoiceResultNote,
  issueQueuedInvoices,
} from "@/lib/billing/auto-invoice";
import { processInvoiceJobs } from "@/lib/billing/invoicing";
import { billingError } from "@/lib/billing/labels";
import { parseEurosToCents } from "@/lib/money";
import { isDateKey } from "@/lib/time/lisbon";
import { createClient } from "@/lib/supabase/server";
import type { AppointmentBilling } from "@/lib/billing/queries";

type R = { ok: boolean; message: string; id?: string };
const BAD: R = { ok: false, message: "Pedido inválido." };
// O Postgres recebe null (o tipo gerado não aceita, mas a função trata o vazio).
const NULL = null as unknown as string;
const METHODS = ["cash", "mbway", "card", "transfer", "other"] as const;
type Method = (typeof METHODS)[number];

/** Resumo de pagamento de uma marcação (para a janela da agenda). */
export async function loadAppointmentBilling(
  appointmentId: string,
): Promise<AppointmentBilling | null> {
  if (!isUuid(appointmentId)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("appointment_billing", {
    p_appt: appointmentId,
  });
  if (error) return null;
  return data as unknown as AppointmentBilling;
}

/**
 * Registar um pagamento de uma marcação, de um pack ou outro. Fica "Por faturar"
 * até se registar a fatura.
 */
export async function registerBillingPayment(input: {
  clientId: string;
  kind: "appointment" | "pack" | "other";
  appointmentId?: string;
  packId?: string;
  amount: string;
  method: string;
  paidOn?: string;
  note?: string;
}): Promise<R> {
  if (!isUuid(input?.clientId)) return BAD;
  const kind = input.kind;
  if (kind !== "appointment" && kind !== "pack" && kind !== "other") return BAD;
  if (kind === "appointment" && !isUuid(input.appointmentId)) return BAD;
  if (kind === "pack" && !isUuid(input.packId)) return BAD;
  const amount = parseEurosToCents(String(input.amount ?? ""));
  if (amount === null || amount < 1 || amount > 10_000_00)
    return { ok: false, message: "Valor em euros (ex.: 40,00)." };
  if (!METHODS.includes(input.method as Method))
    return { ok: false, message: "Escolhe a forma de pagamento." };
  const paidOn = String(input.paidOn ?? "").trim();
  if (paidOn && !isDateKey(paidOn))
    return { ok: false, message: "Data inválida." };
  const note = String(input.note ?? "").trim();
  if (note.length > 200) return { ok: false, message: "Nota muito longa." };
  if (kind === "other" && note.length < 3)
    return { ok: false, message: "Escreve a que se refere o pagamento." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("manual_payments")
    .insert({
      client_id: input.clientId,
      kind,
      appointment_id: kind === "appointment" ? input.appointmentId! : null,
      client_pack_id: kind === "pack" ? input.packId! : null,
      amount_cents: amount,
      method: input.method as Method,
      ...(paidOn ? { paid_on: paidOn } : {}),
      note: note || null,
    })
    .select("id");
  if (error) return { ok: false, message: billingError(error) };
  const invoiceNote = await issueQueuedInvoices();
  refresh();
  return {
    ok: true,
    id: data?.[0]?.id,
    message: invoiceNote
      ? `Pagamento registado. ${invoiceNote}`
      : "Pagamento registado (por faturar).",
  };
}

export async function voidBillingPayment(
  paymentId: string,
  reason: string,
): Promise<R> {
  if (!isUuid(paymentId)) return BAD;
  const supabase = await createClient();
  const { error } = await supabase.rpc("payment_void", {
    p_payment: paymentId,
    p_reason: String(reason ?? ""),
  });
  if (error) return { ok: false, message: billingError(error) };
  refresh();
  return { ok: true, message: "Pagamento anulado." };
}

/** Registar a fatura emitida no programa de faturação. */
export async function setPaymentInvoice(input: {
  paymentId: string;
  number: string;
  issuedOn?: string;
  /** Vazio = consumidor final. */
  nif?: string;
}): Promise<R> {
  if (!isUuid(input?.paymentId)) return BAD;
  const issuedOn = String(input.issuedOn ?? "").trim();
  if (issuedOn && !isDateKey(issuedOn))
    return { ok: false, message: "Data inválida." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("payment_set_invoice", {
    p_payment: input.paymentId,
    p_number: String(input.number ?? ""),
    p_issued_on: issuedOn || NULL,
    p_nif: String(input.nif ?? "").trim() || NULL,
  });
  if (error) return { ok: false, message: billingError(error) };
  refresh();
  return {
    ok: true,
    message: String(input.nif ?? "").trim()
      ? "Fatura registada (com NIF)."
      : "Fatura registada (consumidor final).",
  };
}

export async function voidPaymentInvoice(
  invoiceId: string,
  reason: string,
): Promise<R> {
  if (!isUuid(invoiceId)) return BAD;
  const supabase = await createClient();
  const { error } = await supabase.rpc("payment_invoice_void", {
    p_invoice: invoiceId,
    p_reason: String(reason ?? ""),
  });
  if (error) return { ok: false, message: billingError(error) };
  refresh();
  return {
    ok: true,
    message: "Fatura anulada: o pagamento volta a «Por faturar».",
  };
}

export async function sellPack(input: {
  clientId: string;
  packTypeId: string;
  startsOn?: string;
}): Promise<R> {
  if (!isUuid(input?.clientId) || !isUuid(input?.packTypeId)) return BAD;
  const startsOn = String(input.startsOn ?? "").trim();
  if (startsOn && !isDateKey(startsOn))
    return { ok: false, message: "Data inválida." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("pack_sell", {
    p_client: input.clientId,
    p_pack_type: input.packTypeId,
    p_starts_on: startsOn || NULL,
  });
  if (error) return { ok: false, message: billingError(error) };
  refresh();
  return {
    ok: true,
    id: data as unknown as string,
    message: "Pack vendido. Regista o pagamento (agora ou mais tarde).",
  };
}

export async function extendPack(input: {
  packId: string;
  expiresOn: string;
  reason: string;
}): Promise<R> {
  if (!isUuid(input?.packId)) return BAD;
  const expires = String(input.expiresOn ?? "").trim();
  if (expires && !isDateKey(expires))
    return { ok: false, message: "Data inválida." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("pack_extend", {
    p_pack: input.packId,
    p_expires_on: expires || NULL,
    p_reason: String(input.reason ?? ""),
  });
  if (error) return { ok: false, message: billingError(error) };
  refresh();
  return { ok: true, message: "Prazo do pack alterado." };
}

export async function cancelPack(packId: string, reason: string): Promise<R> {
  if (!isUuid(packId)) return BAD;
  const supabase = await createClient();
  const { error } = await supabase.rpc("pack_cancel", {
    p_pack: packId,
    p_reason: String(reason ?? ""),
  });
  if (error) return { ok: false, message: billingError(error) };
  refresh();
  return { ok: true, message: "Pack cancelado." };
}

/** Pagar a marcação com uma sessão de um pack (ou tirar: packId vazio). */
export async function setAppointmentPack(
  appointmentId: string,
  packId: string | null,
): Promise<R> {
  if (!isUuid(appointmentId) || (packId !== null && !isUuid(packId)))
    return BAD;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("appointments")
    .update({ client_pack_id: packId })
    .eq("id", appointmentId)
    .select("id");
  if (error) return { ok: false, message: billingError(error) };
  if (!data?.length)
    return { ok: false, message: "Não tens permissão para isto." };
  refresh();
  return {
    ok: true,
    message: packId
      ? "Sessão descontada do pack."
      : "Sessão devolvida ao pack.",
  };
}

/** Registar a mesma fatura em vários pagamentos (ex.: uma fatura-recibo para dois). */
export async function setPaymentsInvoice(input: {
  paymentIds: string[];
  number: string;
  issuedOn?: string;
  nif?: string;
}): Promise<R & { invoiceIds?: string[] }> {
  const ids = Array.isArray(input?.paymentIds) ? input.paymentIds : [];
  if (!ids.length || ids.length > 50 || !ids.every(isUuid)) return BAD;
  const issuedOn = String(input.issuedOn ?? "").trim();
  if (issuedOn && !isDateKey(issuedOn))
    return { ok: false, message: "Data inválida." };
  const supabase = await createClient();
  const done: string[] = [];
  for (const id of ids) {
    const { data, error } = await supabase.rpc("payment_set_invoice", {
      p_payment: id,
      p_number: String(input.number ?? ""),
      p_issued_on: issuedOn || NULL,
      p_nif: String(input.nif ?? "").trim() || NULL,
    });
    if (error) {
      // Desfaz os que já ficaram registados neste pedido.
      for (const inv of done)
        await supabase.rpc("payment_invoice_void", {
          p_invoice: inv,
          p_reason: "Registo em lote interrompido",
        });
      return { ok: false, message: billingError(error) };
    }
    done.push(data as unknown as string);
  }
  refresh();
  const nif = String(input.nif ?? "").trim();
  return {
    ok: true,
    invoiceIds: done,
    message: `Fatura ${String(input.number).trim()} registada${ids.length > 1 ? ` em ${ids.length} pagamentos` : ""} (${nif ? "com NIF" : "consumidor final"}).`,
  };
}

/** "Desfazer" logo a seguir, ou "Corrigir" mais tarde: o pagamento volta a «Por faturar». */
export async function undoInvoices(
  invoiceIds: string[],
  reason: string,
): Promise<R> {
  const ids = Array.isArray(invoiceIds) ? invoiceIds : [];
  if (!ids.length || ids.length > 50 || !ids.every(isUuid)) return BAD;
  const supabase = await createClient();
  for (const id of ids) {
    const { error } = await supabase.rpc("payment_invoice_void", {
      p_invoice: id,
      p_reason: String(reason ?? ""),
    });
    if (error) return { ok: false, message: billingError(error) };
  }
  refresh();
  return {
    ok: true,
    message:
      ids.length > 1
        ? "Faturas desfeitas: os pagamentos voltaram a «Por faturar»."
        : "Fatura desfeita: o pagamento voltou a «Por faturar».",
  };
}

/** Trocar entre "com NIF" e "consumidor final" (mesmo número de fatura). */
export async function changeInvoiceNif(input: {
  invoiceId: string;
  paymentId: string;
  number: string;
  issuedOn: string;
  nif?: string;
}): Promise<R> {
  if (!isUuid(input?.invoiceId) || !isUuid(input?.paymentId)) return BAD;
  const supabase = await createClient();
  const { error: e1 } = await supabase.rpc("payment_invoice_void", {
    p_invoice: input.invoiceId,
    p_reason: "Troca de NIF / consumidor final",
  });
  if (e1) return { ok: false, message: billingError(e1) };
  const { error: e2 } = await supabase.rpc("payment_set_invoice", {
    p_payment: input.paymentId,
    p_number: String(input.number ?? ""),
    p_issued_on: isDateKey(input.issuedOn) ? input.issuedOn : NULL,
    p_nif: String(input.nif ?? "").trim() || NULL,
  });
  if (e2) return { ok: false, message: billingError(e2) };
  refresh();
  return {
    ok: true,
    message: String(input.nif ?? "").trim()
      ? "Fatura corrigida: com NIF."
      : "Fatura corrigida: consumidor final.",
  };
}

/**
 * Emitir a fatura-recibo no Moloni para um ou mais pagamentos do mesmo cliente
 * (nif vazio = consumidor final). Emite logo; se o Moloni falhar, tenta sozinho mais tarde.
 */
export async function requestMoloniInvoice(input: {
  paymentIds: string[];
  nif?: string;
}): Promise<R> {
  const ids = Array.isArray(input?.paymentIds) ? input.paymentIds : [];
  if (!ids.length || ids.length > 50 || !ids.every(isUuid)) return BAD;
  const supabase = await createClient();
  const { data: job, error } = await supabase.rpc("invoice_request", {
    p_payments: ids,
    p_nif: String(input.nif ?? "").trim() || NULL,
  });
  if (error) return { ok: false, message: billingError(error) };
  let note: string | null = null;
  let ok = true;
  try {
    const r = await processInvoiceJobs({ jobId: job as unknown as string });
    note = invoiceResultNote(r);
    ok = !r || r.failed === 0;
  } catch {
    note = null;
  }
  refresh();
  return {
    ok,
    message:
      note ?? "Pedido enviado: a fatura-recibo vai ser emitida no Moloni.",
  };
}

export async function retryInvoiceJob(jobId: string): Promise<R> {
  if (!isUuid(jobId)) return BAD;
  const supabase = await createClient();
  const { error } = await supabase.rpc("invoice_job_retry", { p_job: jobId });
  if (error) return { ok: false, message: billingError(error) };
  let note: string | null = null;
  try {
    note = invoiceResultNote(await processInvoiceJobs({ jobId }));
  } catch {
    note = null;
  }
  refresh();
  return { ok: true, message: note ?? "Vai ser emitida outra vez." };
}

export async function cancelInvoiceJob(
  jobId: string,
  reason: string,
): Promise<R> {
  if (!isUuid(jobId)) return BAD;
  const supabase = await createClient();
  const { error } = await supabase.rpc("invoice_job_cancel", {
    p_job: jobId,
    p_reason: String(reason ?? ""),
  });
  if (error) return { ok: false, message: billingError(error) };
  refresh();
  return {
    ok: true,
    message: "Emissão cancelada: o pagamento fica «Por faturar».",
  };
}

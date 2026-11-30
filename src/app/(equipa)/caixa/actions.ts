"use server";

import { refresh } from "next/cache";
import { isUuid } from "@/lib/agenda/booking";
import { billingError } from "@/lib/billing/labels";
import { parseEurosToCents } from "@/lib/money";
import { isDateKey } from "@/lib/time/lisbon";
import { createClient } from "@/lib/supabase/server";
import type { AppointmentBilling, ClientAccount } from "@/lib/billing/queries";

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

/** Conta do cliente (packs, dívida, pagamentos). */
export async function loadClientAccount(
  clientId: string,
): Promise<ClientAccount | null> {
  if (!isUuid(clientId)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("client_account", {
    p_client: clientId,
  });
  if (error) return null;
  return data as unknown as ClientAccount;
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
  refresh();
  return {
    ok: true,
    id: data?.[0]?.id,
    message: "Pagamento registado (por faturar).",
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

import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { CashTotalRow } from "./cash";
import type { InvoiceState } from "./labels";
import type { PackType } from "./packs";

export type BillingPayment = {
  id: string;
  client_id: string;
  client_name?: string;
  client_nif?: string | null;
  kind: string;
  amount_cents: number;
  method: string;
  paid_on: string;
  note: string | null;
  appointment_id: string | null;
  client_pack_id: string | null;
  /** Artigo do Pilates (cópia do nome) e mês da mensalidade. */
  item_name?: string | null;
  period_month?: string | null;
  /** Veio de um pagamento online (MB WAY / referência Multibanco). */
  online?: boolean;
  voided: boolean;
  void_reason: string | null;
  invoice: {
    id: string;
    number: string;
    issued_on: string;
    nif: string | null;
    /** manual = número escrito à mão; moloni = emitida pela app. */
    source?: "manual" | "moloni";
  } | null;
  /** Emissão no Moloni em curso, com erro ou de teste. */
  job?: {
    id: string;
    status: "queued" | "processing" | "failed" | "test";
    error: string | null;
  } | null;
  state: InvoiceState;
};

export type ClientPack = {
  id: string;
  name: string;
  sessions_total: number;
  used: number;
  price_cents: number;
  paid_cents: number;
  starts_on: string;
  expires_on: string | null;
  cancelled: boolean;
  cancel_reason: string | null;
  services: string[];
};

export type ClientAccount = {
  packs: ClientPack[];
  unpaid: {
    id: string;
    starts_at: string;
    service: string;
    due_cents: number;
    price_cents: number;
  }[];
  /** Mensalidades do Pilates em dívida (passou o dia limite sem pagamento). */
  pilates_due?: {
    month: string;
    plan_id: string;
    price_cents: number;
    product_name: string;
    due_on: string;
  }[];
  payments: BillingPayment[];
};

export type AppointmentBilling = {
  price_cents: number;
  paid_cents: number;
  client_pack_id: string | null;
  client_debt_cents: number;
  payments: BillingPayment[];
  packs: {
    id: string;
    name: string;
    remaining: number;
    expires_on: string | null;
  }[];
};

export type CashSummary = {
  totals: CashTotalRow[];
  payments: BillingPayment[];
  pending: BillingPayment[];
  debtors: {
    client_id: string;
    client_name: string;
    debt_cents: number;
    /** Parte da dívida que é de mensalidades do Pilates. */
    pilates_cents?: number;
  }[];
};

export async function listPackTypes(): Promise<PackType[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("pack_types")
    .select(
      "id, name, sessions, price_cents, validity_days, is_active, pack_type_services(service_id)",
    )
    .order("is_active", { ascending: false })
    .order("name");
  return (data ?? []).map((t) => ({
    id: t.id,
    name: t.name,
    sessions: t.sessions,
    priceCents: t.price_cents,
    validityDays: t.validity_days,
    isActive: t.is_active,
    serviceIds: t.pack_type_services.map((s) => s.service_id),
  }));
}

/** A faturação no Moloni está ligada? (null sem permissão para ver as definições.) */
export async function loadInvoicingEnabled(): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("invoicing_settings")
    .select("moloni_enabled")
    .maybeSingle();
  return Boolean(data?.moloni_enabled);
}

export async function loadCash(
  from: string,
  to: string,
): Promise<CashSummary | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("cash_summary", {
    p_from: from,
    p_to: to,
  });
  if (error) return null;
  return data as unknown as CashSummary;
}

export async function loadClientAccountServer(
  clientId: string,
): Promise<ClientAccount | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("client_account", {
    p_client: clientId,
  });
  if (error) return null;
  return data as unknown as ClientAccount;
}

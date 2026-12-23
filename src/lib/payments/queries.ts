import "server-only";
import { createClient } from "@/lib/supabase/server";
import { historyItem, type HistoryItem, type HistoryRow } from "./history";
import {
  parseBookingPayInfo,
  parseOnlinePayment,
  parsePayables,
  type BookingPayInfo,
  type OnlinePayment,
  type Payable,
} from "./rules";

export type PortalPayables = {
  open: boolean;
  methods: { mbway: boolean; mb_reference: boolean };
  lines: Payable[];
  payments: OnlinePayment[];
};

const methodsOf = (v: unknown) => {
  const o = (v ?? {}) as Record<string, unknown>;
  return { mbway: o.mbway === true, mb_reference: o.mb_reference === true };
};

/** Área de cliente: o que tenho por pagar e os pagamentos online recentes. */
export async function loadPortalPayables(): Promise<PortalPayables | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_payables");
  if (error || !data) return null;
  const o = data as Record<string, unknown>;
  return {
    open: o.open === true,
    methods: methodsOf(o.methods),
    lines: parsePayables(o.lines),
    payments: Array.isArray(o.payments)
      ? o.payments.flatMap((p) => parseOnlinePayment(p) ?? [])
      : [],
  };
}

/** Marcar online: é preciso pagar logo (e quantos minutos fica a hora guardada)? */
export async function loadBookingPayInfo(): Promise<BookingPayInfo | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_booking_pay_info");
  if (error || !data) return null;
  return parseBookingPayInfo(data);
}

export type StaffRequest = {
  id: string;
  amountCents: number;
  labels: string[];
  status: "open" | "paid" | "cancelled" | "expired";
  expiresAt: string;
  emailStatus: string | null;
  createdAt: string;
};

export type StaffPayables = {
  enabled: boolean;
  hasEmail: boolean;
  lines: Payable[];
  requests: StaffRequest[];
};

/** Ficha do cliente (conta): o que se pode pedir por email e os pedidos feitos. */
export async function loadStaffPayables(
  clientId: string,
): Promise<StaffPayables | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("client_payables_staff", {
    p_client: clientId,
  });
  if (error || !data) return null;
  const o = data as Record<string, unknown>;
  return {
    enabled: o.enabled === true,
    hasEmail: o.has_email === true,
    lines: parsePayables(o.lines),
    requests: Array.isArray(o.requests)
      ? o.requests.map((r) => {
          const x = r as Record<string, unknown>;
          const st = x.status;
          return {
            id: String(x.id),
            amountCents: Number(x.amount_cents ?? 0),
            labels: parsePayables(x.lines).map((l) => l.label),
            status:
              st === "paid" || st === "cancelled" || st === "expired"
                ? st
                : "open",
            expiresAt: String(x.expires_at ?? ""),
            emailStatus:
              typeof x.email_status === "string" ? x.email_status : null,
            createdAt: String(x.created_at ?? ""),
          };
        })
      : [],
  };
}

export type StaffOnlinePayment = OnlinePayment & {
  clientId: string;
  clientName: string;
  fromRequest: boolean;
  needsReview: boolean;
  reviewNote: string | null;
  error: string | null;
};

/** Caixa → Pagamentos online. */
export async function loadOnlinePayments(
  from: string,
  to: string,
): Promise<StaffOnlinePayment[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("online_payments_list", {
    p_from: from,
    p_to: to,
  });
  if (error || !Array.isArray(data)) return null;
  return data.flatMap((row) => {
    const p = parseOnlinePayment(row);
    if (!p) return [];
    const x = row as Record<string, unknown>;
    return [
      {
        ...p,
        clientId: String(x.client_id),
        clientName: String(x.client_name ?? ""),
        fromRequest: x.from_request === true,
        needsReview: x.needs_review === true,
        reviewNote: typeof x.review_note === "string" ? x.review_note : null,
        error: typeof x.error === "string" ? x.error : null,
      },
    ];
  });
}

/** Área de cliente: os pagamentos feitos (na clínica ou online) e a fatura-recibo de cada um. */
export async function loadPortalPaymentHistory(): Promise<HistoryItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_payment_history", {
    p_limit: 50,
  });
  if (error || !data) return [];
  return (data as unknown as HistoryRow[]).map(historyItem);
}

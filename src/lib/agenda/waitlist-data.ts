import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { loadContacts } from "@/lib/clients/contacts";
import {
  DEFAULT_DEADLINES,
  type WaitlistDeadlines,
  type WaitlistEntry,
} from "./waitlist";

type Sb = Awaited<ReturnType<typeof createClient>>;

const COLUMNS = `id, client_id, discipline_id, service_id, staff_ids, urgency, note, remind_on,
  created_at, status, close_reason, closed_at, appointment_id,
  client:clients(full_name), discipline:disciplines(name), service:services(name)`;

export type ClosedWaitlistEntry = WaitlistEntry & {
  status: "booked" | "removed";
  closeReason: string | null;
  closedAt: string;
};

/** Prazos por urgência (Definições → Lista de espera). */
export async function loadDeadlines(supabase: Sb): Promise<WaitlistDeadlines> {
  const { data } = await supabase
    .from("booking_waitlist_settings")
    .select("very_urgent_days, urgent_days, normal_days, low_days")
    .maybeSingle();
  if (!data) return DEFAULT_DEADLINES;
  return {
    very_urgent: data.very_urgent_days,
    urgent: data.urgent_days,
    normal: data.normal_days,
    low: data.low_days,
  };
}

/**
 * Entradas em espera (e, se pedido, as que saíram há pouco). O RLS só as mostra a
 * quem pode marcar; telefones só para quem tem `clients.contacts`.
 */
export async function loadWaitlist(
  supabase: Sb,
  { closedLimit = 0 }: { closedLimit?: number } = {},
) {
  const [openRes, closedRes, deadlines] = await Promise.all([
    supabase
      .from("booking_waitlist")
      .select(COLUMNS)
      .eq("status", "open")
      .order("created_at")
      .limit(500),
    closedLimit
      ? supabase
          .from("booking_waitlist")
          .select(COLUMNS)
          .neq("status", "open")
          .order("closed_at", { ascending: false })
          .limit(closedLimit)
      : Promise.resolve({ data: [] as never[], error: null }),
    loadDeadlines(supabase),
  ]);
  if (openRes.error)
    throw new Error(`Erro ao ler a lista de espera: ${openRes.error.code}`);
  const rows = [...(openRes.data ?? []), ...(closedRes.data ?? [])];
  const contacts = await loadContacts(
    supabase,
    rows.map((r) => r.client_id),
  );
  const toEntry = (r: (typeof rows)[number]): WaitlistEntry => ({
    id: r.id,
    clientId: r.client_id,
    clientName: r.client?.full_name ?? "—",
    clientPhone: contacts.get(r.client_id)?.phone ?? null,
    disciplineId: r.discipline_id ?? "",
    disciplineName: r.discipline?.name ?? "",
    serviceId: r.service_id,
    serviceName: r.service?.name ?? null,
    staffIds: r.staff_ids ?? [],
    urgency: r.urgency,
    note: r.note,
    remindOn: r.remind_on,
    createdAt: r.created_at,
  });
  return {
    deadlines,
    entries: (openRes.data ?? []).map(toEntry),
    closed: (closedRes.data ?? []).map((r): ClosedWaitlistEntry => ({
      ...toEntry(r),
      status: r.status as "booked" | "removed",
      closeReason: r.close_reason,
      closedAt: r.closed_at ?? r.created_at,
    })),
  };
}

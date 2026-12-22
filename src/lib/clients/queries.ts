import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { AppointmentStatus } from "@/lib/agenda/types";
import { pickCurrentAppointment } from "@/lib/agenda/open-link";
import { dateKeyOf, fromLocal } from "@/lib/time/lisbon";
import { idsByContact, loadContacts } from "./contacts";
import {
  CLIENT_STATUSES,
  type ClientListFilters,
  type ClientStatus,
} from "./list";
import type { ClientRow } from "./form";

export const PAGE_SIZE = 50;

export type ClientListItem = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  nif: string | null;
  legacyRef: string | null;
  isActive: boolean;
  birthDate: string | null;
  status: ClientStatus;
  lastVisit: string | null;
  nextVisit: string | null;
};

/**
 * Lista de clientes com última vinda, próxima marcação e estado
 * (`clients_overview`; o RLS decide o que cada pessoa conta).
 */
export async function listClients(
  f: ClientListFilters,
  opts: { limit?: number; offset?: number } = {},
): Promise<{ rows: ClientListItem[]; total: number }> {
  const supabase = await createClient();
  const contactIds = await idsByContact(supabase, f.q);
  const limit = opts.limit ?? PAGE_SIZE;
  const { data, error } = await supabase.rpc("clients_overview", {
    p_q: f.q || undefined,
    p_contact_ids: contactIds.length ? contactIds : undefined,
    p_letter: f.letter ?? undefined,
    p_status: f.inactive ? undefined : (f.status ?? undefined),
    p_birthdays: f.birthdays,
    p_inactive: f.inactive,
    p_limit: limit,
    p_offset: opts.offset ?? (f.page - 1) * limit,
  });
  if (error) throw new Error(`Erro ao ler clientes: ${error.code ?? ""}`);
  const list = data ?? [];
  const contacts = await loadContacts(
    supabase,
    list.map((c) => c.id),
  );
  return {
    total: Number(list[0]?.total ?? 0),
    rows: list.map((c) => ({
      id: c.id,
      name: c.full_name,
      phone: contacts.get(c.id)?.phone ?? null,
      email: contacts.get(c.id)?.email ?? null,
      nif: c.nif,
      legacyRef: c.legacy_ref,
      isActive: c.is_active,
      birthDate: c.birth_date,
      status: (CLIENT_STATUSES as readonly string[]).includes(c.status)
        ? (c.status as ClientStatus)
        : "potential",
      lastVisit: c.last_visit,
      nextVisit: c.next_visit,
    })),
  };
}

export type ClientDetail = ClientRow & {
  id: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  /** Ficha repetida que foi junta a outra. */
  merged_into: string | null;
  preferredStaffName: string | null;
  discountName: string | null;
  /** Quem não tem `clients.contacts` não recebe telefone nem email. */
  contactsHidden: boolean;
};

export async function getClient(id: string): Promise<ClientDetail | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("clients")
    .select(
      `id, full_name, nif, birth_date, legacy_ref,
       preferred_staff_id, agenda_note, billing_name, billing_address, postal_code,
       city, source, discount_id, sex, profession, is_active, created_at, updated_at, merged_into,
       discount:discounts(name),
       preferred:staff_members(display_name)`,
    )
    .eq("id", id)
    .maybeSingle();
  if (error || !data) return null;
  const { preferred, discount, ...row } = data;
  const c = (await loadContacts(supabase, [id])).get(id);
  return {
    ...row,
    sex: row.sex === "female" || row.sex === "male" ? row.sex : null,
    phone_e164: c?.phone ?? null,
    phone_alt_e164: c?.phoneAlt ?? null,
    email: c?.email ?? null,
    contactsHidden: !c,
    preferredStaffName: preferred?.display_name ?? null,
    discountName: discount?.name ?? null,
  };
}

export type ClientAppointment = {
  id: string;
  startsAt: string;
  status: AppointmentStatus;
  /** Em stand-by desde (null = não está). */
  standbyAt: string | null;
  staffName: string;
  serviceName: string;
};

/** Marcações do cliente que a pessoa pode ver (o RLS decide). */
export async function clientAppointments(
  id: string,
  limit = 20,
): Promise<{ upcoming: ClientAppointment[]; past: ClientAppointment[] }> {
  const supabase = await createClient();
  const now = new Date().toISOString();
  const sel = `id, starts_at, status, standby_at,
    staff:staff_members!appointments_staff_id_fkey(display_name),
    service:services(name)`;
  const [up, past] = await Promise.all([
    supabase
      .from("appointments")
      .select(sel)
      .eq("client_id", id)
      .gte("starts_at", now)
      .order("starts_at")
      .limit(limit),
    supabase
      .from("appointments")
      .select(sel)
      .eq("client_id", id)
      .lt("starts_at", now)
      .order("starts_at", { ascending: false })
      .limit(limit),
  ]);
  const map = (rows: typeof up.data) =>
    (rows ?? []).map((a) => ({
      id: a.id,
      startsAt: a.starts_at,
      status: a.status,
      standbyAt: a.standby_at,
      staffName: a.staff?.display_name ?? "—",
      serviceName: a.service?.name ?? "—",
    }));
  return { upcoming: map(up.data), past: map(past.data) };
}

export async function staffOptions(): Promise<{ id: string; name: string }[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("staff_members")
    .select("id, display_name")
    .eq("is_active", true)
    .order("display_name");
  return (data ?? []).map((s) => ({ id: s.id, name: s.display_name }));
}

/** Regista que a ficha foi aberta (quem e quando; nunca os dados). */
export async function logClientView(id: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("log_client_view", { p_client_id: id });
  if (error) throw new Error("Não foi possível registar a consulta da ficha.");
}

/** Descontos ativos (para o desconto habitual na ficha). */
export async function activeDiscountOptions(): Promise<
  { id: string; name: string }[]
> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("discounts")
    .select("id, name")
    .eq("is_active", true)
    .order("sort")
    .order("name");
  return data ?? [];
}

/** Estado (Ativo/Perdido/Potencial) e última vinda de um cliente (as mesmas regras da lista). */
export async function clientStanding(c: {
  id: string;
  full_name: string;
  is_active: boolean;
}): Promise<{ status: ClientStatus; lastVisit: string | null } | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("clients_overview", {
    p_q: c.full_name,
    p_inactive: !c.is_active,
    p_limit: 200,
  });
  const row = (data ?? []).find((r) => r.id === c.id);
  if (!row) return null;
  return {
    status: (CLIENT_STATUSES as readonly string[]).includes(row.status)
      ? (row.status as ClientStatus)
      : "potential",
    lastVisit: row.last_visit,
  };
}

/**
 * Marcação a abrir a partir da ficha (a de hoje ou a próxima; `pickCurrentAppointment`).
 * O RLS decide: quem só vê a própria agenda só encontra as suas.
 */
export async function clientCurrentAppointment(
  id: string,
): Promise<{ id: string; startsAt: string; today: boolean } | null> {
  const supabase = await createClient();
  const now = new Date();
  const { data } = await supabase
    .from("appointments")
    .select("id, starts_at, ends_at, status")
    .eq("client_id", id)
    .not("status", "in", "(cancelled_on_time,cancelled_late)")
    .gte("starts_at", fromLocal(dateKeyOf(now)).toISOString())
    .order("starts_at")
    .limit(20);
  const picked = pickCurrentAppointment(
    (data ?? []).map((a) => ({
      id: a.id,
      startsAt: a.starts_at,
      endsAt: a.ends_at,
      status: a.status,
    })),
    now,
  );
  return picked
    ? {
        id: picked.appt.id,
        startsAt: picked.appt.startsAt,
        today: picked.today,
      }
    : null;
}

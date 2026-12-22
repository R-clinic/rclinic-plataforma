import "server-only";
import { createClient } from "@/lib/supabase/server";
import { loadContacts } from "@/lib/clients/contacts";

export type Followup = {
  appointmentId: string;
  clientId: string;
  clientName: string;
  startsAt: string;
  status: string;
  staffName: string;
  attempts: number;
  lastAttemptAt: string | null;
  lastAttemptBy: string | null;
  nextStartsAt: string | null;
  /** Só com `clients.contacts`. */
  phone: string | null;
  email: string | null;
};

/** Lista «Contactar» (a BD decide quem entra; vazia sem `agenda.manage`). */
export async function loadFollowups(): Promise<Followup[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("no_show_followups");
  if (error)
    throw new Error(`Erro ao ler a lista Contactar: ${error.code ?? ""}`);
  const rows = data ?? [];
  const contacts = await loadContacts(
    supabase,
    rows.map((r) => r.client_id),
  );
  return rows.map((r) => {
    const c = contacts.get(r.client_id);
    return {
      appointmentId: r.appointment_id,
      clientId: r.client_id,
      clientName: r.client_name,
      startsAt: r.starts_at,
      status: r.status,
      staffName: r.staff_name ?? "",
      attempts: r.attempts,
      lastAttemptAt: r.last_attempt_at,
      lastAttemptBy: r.last_attempt_by,
      nextStartsAt: r.next_starts_at,
      phone: c?.phone ?? c?.phoneAlt ?? null,
      email: c?.email ?? null,
    };
  });
}

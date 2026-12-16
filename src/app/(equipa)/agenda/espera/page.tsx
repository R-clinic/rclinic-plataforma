import type { Metadata } from "next";
import { WaitlistBoard } from "@/components/agenda/WaitlistBoard";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { loadWaitlist } from "@/lib/agenda/waitlist-data";
import { isUuid } from "@/lib/agenda/booking";
import { createClient } from "@/lib/supabase/server";
import { dateKeyOf } from "@/lib/time/lisbon";
import { formatDateKey } from "@/lib/time/format";

export const metadata: Metadata = { title: "Lista de espera" };
export const instant = false;

export default async function WaitlistPage({
  searchParams,
}: PageProps<"/agenda/espera">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("agenda.manage") && !perms.has("agenda.manage_own"))
    return (
      <main className="p-8">
        <p>Não tens permissão para ver a lista de espera.</p>
      </main>
    );

  const sp = await searchParams;
  const supabase = await createClient();
  const [wl, discRes, svcRes, staffRes, ssRes, clientRes] = await Promise.all([
    loadWaitlist(supabase, { closedLimit: 20 }),
    supabase
      .from("disciplines")
      .select("id, name")
      .eq("is_active", true)
      .order("sort"),
    supabase
      .from("services")
      .select("id, name, discipline_id")
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("staff_members")
      .select("id, display_name, calendar_color")
      .eq("is_active", true)
      .eq("has_agenda", true)
      .order("agenda_sort")
      .order("display_name"),
    supabase.from("staff_services").select("staff_id, service_id"),
    // "Pôr na lista de espera" a partir da ficha do cliente.
    typeof sp.cliente === "string" && isUuid(sp.cliente)
      ? supabase
          .from("clients")
          .select("id, full_name")
          .eq("id", sp.cliente)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const staffServices: Record<string, string[]> = {};
  for (const r of ssRes.data ?? [])
    (staffServices[r.staff_id] ??= []).push(r.service_id);

  // "Pôr na lista de espera" a partir de um espaço vazio da agenda.
  const startStaff =
    typeof sp.profissional === "string" && isUuid(sp.profissional)
      ? [sp.profissional]
      : undefined;
  const when =
    typeof sp.quando === "string"
      ? /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(sp.quando)
      : null;
  const startNote = when
    ? `Pode vir ${formatDateKey(when[1])} às ${when[2]}`
    : undefined;

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
      <WaitlistBoard
        entries={wl.entries}
        closed={wl.closed}
        deadlines={wl.deadlines}
        todayKey={dateKeyOf(new Date())}
        disciplines={discRes.data ?? []}
        services={(svcRes.data ?? []).map((s) => ({
          id: s.id,
          name: s.name,
          disciplineId: s.discipline_id,
        }))}
        staff={(staffRes.data ?? []).map((s) => ({
          id: s.id,
          name: s.display_name,
          color: s.calendar_color,
        }))}
        staffServices={staffServices}
        manageAll={perms.has("agenda.manage")}
        myStaffId={session.staff.id}
        canCreateClient={perms.has("clients.manage")}
        canViewClient={perms.has("clients.view")}
        canEditDeadlines={perms.has("catalog.manage")}
        startOpen={sp.novo === "1"}
        startStaffIds={startStaff}
        startNote={startNote}
        startClient={
          clientRes.data
            ? {
                id: clientRes.data.id,
                name: clientRes.data.full_name,
                phone: null,
                email: null,
              }
            : null
        }
      />
    </main>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { SessionPanel } from "@/components/pilates/SessionPanel";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { isUuid } from "@/lib/agenda/booking";
import { loadSession } from "@/lib/pilates/queries";
import { createClient } from "@/lib/supabase/server";
import { dateKeyOf, formatLongDate, formatTime } from "@/lib/time/lisbon";

export const metadata: Metadata = { title: "Pilates — aula" };
export const instant = false;

export default async function PilatesSessionPage({
  params,
}: PageProps<"/aulas/aula/[id]">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("pilates.attendance") && !perms.has("pilates.manage"))
    return null;
  const { id } = await params;
  const s = isUuid(id) ? await loadSession(id) : null;
  if (!s) return <p>Aula não encontrada.</p>;

  const supabase = await createClient();
  const { data: instr } = await supabase
    .from("staff_services")
    .select("staff:staff_members(id, display_name, is_active)")
    .eq("service_id", s.serviceId);
  const instructors = (instr ?? [])
    .map((x) => (Array.isArray(x.staff) ? x.staff[0] : x.staff))
    .filter(
      (x): x is { id: string; display_name: string; is_active: boolean } =>
        !!x && x.is_active,
    )
    .map((x) => ({ id: x.id, name: x.display_name }));

  const start = new Date(s.startsAt);
  return (
    <div className="flex flex-col gap-4">
      <Link
        href={`/aulas?semana=${dateKeyOf(start)}`}
        className="text-sm font-semibold underline"
      >
        ← Voltar à semana
      </Link>
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold">{s.name}</h2>
        <p className="text-muted first-letter:uppercase">
          {formatLongDate(dateKeyOf(start))}, {formatTime(start)}–
          {formatTime(new Date(s.endsAt))} · {s.room} · {s.instructor}
        </p>
        {s.cancelled && (
          <p
            role="status"
            className="rounded-xl bg-[#fdecec] p-3 text-sm text-[#8a1c1c]"
          >
            Aula cancelada{s.cancelReason ? `: ${s.cancelReason}` : "."}
          </p>
        )}
      </div>
      <SessionPanel
        session={s}
        instructors={instructors}
        canManage={perms.has("pilates.manage")}
        canCreateClient={perms.has("clients.manage")}
        started={start.getTime() <= new Date().getTime() + 60 * 60 * 1000}
      />
    </div>
  );
}

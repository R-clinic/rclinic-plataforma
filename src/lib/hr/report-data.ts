import "server-only";
import { createClient } from "@/lib/supabase/server";
import { addMonths, fromLocal } from "@/lib/time/lisbon";
import { clockEvents, leaveRequests } from "./queries";
import { monthDays, monthlyReport, type ReportRow } from "./report";

/** Junta tudo o que o resumo do mês precisa (o RLS limita a quem gere o RH). */
export async function loadMonthlyReport(month: string): Promise<ReportRow[]> {
  const days = monthDays(month);
  const first = days[0];
  const last = days.at(-1)!;
  const supabase = await createClient();
  const [{ data: staff }, { data: hours }, { data: closures }, leaves, events] =
    await Promise.all([
      supabase
        .from("staff_members")
        .select("id, display_name")
        .eq("is_active", true)
        .order("display_name"),
      supabase
        .from("working_hours")
        .select("staff_id, weekday, start_time, end_time"),
      supabase
        .from("clinic_closures")
        .select("day")
        .gte("day", first)
        .lte("day", last),
      leaveRequests({ fromDay: first, toDay: last, statuses: ["approved"] }),
      clockEvents(
        fromLocal(first).toISOString(),
        fromLocal(addMonths(first, 1)).toISOString(),
      ),
    ]);
  return monthlyReport({
    days,
    staff: (staff ?? []).map((s) => ({
      id: s.id,
      name: s.display_name,
      hours: (hours ?? [])
        .filter((h) => h.staff_id === s.id)
        .map((h) => ({
          weekday: h.weekday,
          start: h.start_time.slice(0, 5),
          end: h.end_time.slice(0, 5),
        })),
    })),
    closures: (closures ?? []).map((c) => c.day),
    leaves: leaves.map((l) => ({
      staffId: l.staffId,
      kind: l.kind,
      from: l.from,
      to: l.to,
    })),
    events: events.map((e) => ({
      staffId: e.staffId,
      kind: e.kind,
      at: e.at,
      voided: e.voided,
    })),
  });
}

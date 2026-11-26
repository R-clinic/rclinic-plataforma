import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ClockKind } from "./time";
import type { LeaveKind, LeaveStatus } from "./leave";

export type ClockRow = {
  id: string;
  staffId: string;
  kind: ClockKind;
  at: string;
  source: string;
  locationOk: boolean | null;
  networkOk: boolean | null;
  note: string | null;
  voided: boolean;
  voidReason: string | null;
};

/** Registos de ponto num intervalo (o RLS limita: o próprio, ou todos para quem gere). */
export async function clockEvents(
  fromIso: string,
  toIso: string,
  staffId?: string,
): Promise<ClockRow[]> {
  const supabase = await createClient();
  let q = supabase
    .from("time_clock_events")
    .select(
      "id, staff_id, kind, at, source, location_ok, network_ok, note, voided_at, void_reason",
    )
    .gte("at", fromIso)
    .lt("at", toIso)
    .order("at");
  if (staffId) q = q.eq("staff_id", staffId);
  const { data } = await q;
  return (data ?? []).map((e) => ({
    id: e.id,
    staffId: e.staff_id,
    kind: e.kind,
    at: e.at,
    source: e.source,
    locationOk: e.location_ok,
    networkOk: e.network_ok,
    note: e.note,
    voided: e.voided_at !== null,
    voidReason: e.void_reason,
  }));
}

export type LeaveRow = {
  id: string;
  staffId: string;
  staffName: string;
  kind: LeaveKind;
  from: string;
  to: string;
  status: LeaveStatus;
  note: string | null;
  decisionNote: string | null;
  workingDays: number;
};

export async function leaveRequests(opts: {
  staffId?: string;
  fromDay?: string;
  toDay?: string;
  statuses?: LeaveStatus[];
}): Promise<LeaveRow[]> {
  const supabase = await createClient();
  let q = supabase
    .from("leave_requests")
    .select(
      "id, staff_id, kind, starts_on, ends_on, status, note, decision_note, staff:staff_members!leave_requests_staff_id_fkey(display_name)",
    )
    .order("starts_on", { ascending: false });
  if (opts.staffId) q = q.eq("staff_id", opts.staffId);
  if (opts.toDay) q = q.lte("starts_on", opts.toDay);
  if (opts.fromDay) q = q.gte("ends_on", opts.fromDay);
  if (opts.statuses) q = q.in("status", opts.statuses);
  const { data } = await q;
  const rows = data ?? [];
  const days = await Promise.all(
    rows.map((r) =>
      supabase
        .rpc("leave_working_days", {
          p_staff: r.staff_id,
          p_from: r.starts_on,
          p_to: r.ends_on,
        })
        .then((x) => x.data ?? 0),
    ),
  );
  return rows.map((r, i) => ({
    id: r.id,
    staffId: r.staff_id,
    staffName: r.staff?.display_name ?? "—",
    kind: r.kind,
    from: r.starts_on,
    to: r.ends_on,
    status: r.status,
    note: r.note,
    decisionNote: r.decision_note,
    workingDays: days[i],
  }));
}

/** Dias de férias por ano desta pessoa (dela ou o valor das definições). */
export async function leaveAllowance(staffId: string): Promise<number> {
  const supabase = await createClient();
  const [{ data: s }, { data: m }] = await Promise.all([
    supabase.from("hr_settings").select("annual_leave_days").single(),
    supabase
      .from("staff_members")
      .select("annual_leave_days")
      .eq("id", staffId)
      .single(),
  ]);
  return m?.annual_leave_days ?? s?.annual_leave_days ?? 22;
}

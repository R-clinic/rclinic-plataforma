import "server-only";
import { createClient } from "@/lib/supabase/server";
import { packAlertsByClient } from "@/lib/billing/pack-alerts";
import { attendanceChip, attendanceMap } from "@/lib/clients/attendance";
import { addDays, fromLocal } from "@/lib/time/lisbon";
import {
  buildToday,
  type TodayAppointment,
  type TodayRow,
  type TodaySummary,
} from "./today";

export type TodayBirthday = { id: string; name: string; age: number | null };

export type TodayData = {
  rows: TodayRow[];
  summary: TodaySummary;
  birthdays: TodayBirthday[];
  canSeeDebts: boolean;
  canSeeClients: boolean;
};

/**
 * Marcações de um dia (o RLS decide quem vê o quê) e o que a receção precisa de saber
 * de cada cliente. Só números e textos curtos: nada clínico.
 */
export async function loadToday(dateKey: string): Promise<TodayData> {
  const supabase = await createClient();
  const from = fromLocal(dateKey).toISOString();
  const to = fromLocal(addDays(dateKey, 1)).toISOString();

  const [permRes, apptRes, bdayRes] = await Promise.all([
    supabase.rpc("my_permissions"),
    supabase
      .from("appointments")
      .select(
        `id, starts_at, ends_at, status, client_confirmed_at, standby_at,
         client:clients(id, full_name),
         staff:staff_members!appointments_staff_id_fkey(display_name, calendar_color),
         service:services(name)`,
      )
      .gte("starts_at", from)
      .lt("starts_at", to)
      .order("starts_at")
      .limit(500),
    supabase.rpc("clients_birthdays", { p_day: dateKey }),
  ]);
  if (apptRes.error) throw apptRes.error;
  const perms = new Set((permRes.data ?? []) as string[]);

  const appts: TodayAppointment[] = (apptRes.data ?? []).map((a) => ({
    id: a.id,
    startsAt: a.starts_at,
    endsAt: a.ends_at,
    status: a.status,
    standbyAt: a.standby_at,
    clientId: a.client?.id ?? null,
    clientName: a.client?.full_name ?? "—",
    staffName: a.staff?.display_name ?? "",
    staffColor: a.staff?.calendar_color ?? "#5b6b7a",
    serviceName: a.service?.name ?? "",
    confirmedByClient: !!a.client_confirmed_at,
  }));
  const clientIds = [
    ...new Set(appts.map((a) => a.clientId).filter((x): x is string => !!x)),
  ];
  const apptIds = appts.map((a) => a.id);
  const none = Promise.resolve({ data: [] as never[], error: null });

  const [debtRes, qRes, packRes, attRes] = await Promise.all([
    clientIds.length && perms.has("payments.manage")
      ? supabase.rpc("client_debts", { p_ids: clientIds })
      : none,
    apptIds.length
      ? supabase.rpc("appointment_questionnaire_pending", { p_ids: apptIds })
      : none,
    clientIds.length
      ? supabase.rpc("client_pack_alerts", { p_ids: clientIds })
      : none,
    clientIds.length
      ? supabase.rpc("client_attendance", { p_ids: clientIds })
      : none,
  ]);

  const attendance = new Map<string, string>();
  for (const [id, a] of attendanceMap(attRes.data))
    attendance.set(id, attendanceChip(a));

  const { rows, summary } = buildToday(appts, {
    debts: new Map(
      (debtRes.data ?? []).map((d) => [d.client_id, d.debt_cents] as const),
    ),
    questionnairePending: new Set(
      (qRes.data ?? []).map((q) => q.appointment_id),
    ),
    packAlerts: packAlertsByClient(packRes.data, dateKey),
    attendance,
  });

  return {
    rows,
    summary,
    birthdays: (bdayRes.data ?? []).map((b) => ({
      id: b.client_id,
      name: b.full_name,
      age: b.age,
    })),
    canSeeDebts: perms.has("payments.manage"),
    canSeeClients: perms.has("clients.view"),
  };
}

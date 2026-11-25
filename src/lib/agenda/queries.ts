import "server-only";
import { createClient } from "@/lib/supabase/server";
import { tint } from "@/lib/color";
import { dateKeyOf, fromLocal, localMinutes } from "@/lib/time/lisbon";
import { parseTstzRange } from "@/lib/time/pgrange";
import { type AgendaView, viewRange } from "./range";
import {
  type AgendaAppointment,
  type AgendaBlock,
  type AgendaData,
  type AgendaStaff,
  DAY_END_MIN,
  DAY_START_MIN,
} from "./types";

/** Lê tudo o que a agenda precisa para a vista pedida. O RLS decide o que cada pessoa vê. */
export async function loadAgenda(
  view: AgendaView,
  dateKey: string,
  myStaffId: string,
): Promise<AgendaData> {
  const supabase = await createClient();
  const range = viewRange(view, dateKey);
  const fromIso = range.from.toISOString();
  const toIso = range.to.toISOString();
  const lastDay = range.days.at(-1)!;

  const [perms, staffRes, resRes, apptRes, offRes, closRes] = await Promise.all(
    [
      supabase.rpc("my_permissions"),
      supabase
        .from("staff_members")
        .select(
          "id, display_name, calendar_color, staff_disciplines(discipline:disciplines(short_label, sort))",
        )
        .eq("is_active", true)
        .order("display_name"),
      supabase
        .from("resources")
        .select("id, name, capacity")
        .eq("is_active", true)
        .order("sort"),
      supabase
        .from("appointments")
        .select(
          `id, starts_at, ends_at, status, staff_id, resource_id, internal_note, allow_overlap,
         price_cents, discount_cents, source, created_at, updated_at,
         client:clients(id, full_name, phone_e164, agenda_note),
         service:services(id, name, discipline:disciplines(short_label))`,
        )
        .gte("starts_at", fromIso)
        .lt("starts_at", toIso)
        .order("starts_at"),
      supabase
        .from("time_off")
        .select("id, staff_id, resource_id, period, reason")
        .overlaps("period", `[${fromIso},${toIso})`),
      supabase
        .from("clinic_closures")
        .select("day, reason")
        .gte("day", range.days[0])
        .lte("day", lastDay),
    ],
  );

  for (const r of [staffRes, resRes, apptRes, offRes, closRes]) {
    if (r.error) throw new Error(`Erro ao ler a agenda: ${r.error.code ?? ""}`);
  }

  const permissions = perms.data ?? [];
  const viewAll = permissions.includes("agenda.view_all");

  // Só aparecem como colunas os profissionais com especialidade (a receção não).
  const staff: AgendaStaff[] = (staffRes.data ?? [])
    .map((s) => ({
      id: s.id,
      name: s.display_name,
      color: s.calendar_color,
      tint: tint(s.calendar_color),
      specs: (s.staff_disciplines ?? [])
        .map((d) => d.discipline)
        .filter((d): d is { short_label: string; sort: number } => Boolean(d))
        .sort((a, b) => a.sort - b.sort)
        .map((d) => d.short_label),
    }))
    .filter((s) => s.specs.length > 0)
    .filter((s) => viewAll || s.id === myStaffId);

  const appointments: AgendaAppointment[] = (apptRes.data ?? []).map((a) => {
    const start = new Date(a.starts_at);
    const end = new Date(a.ends_at);
    const startMin = localMinutes(start);
    const sameDay = dateKeyOf(end) === dateKeyOf(start);
    return {
      id: a.id,
      dateKey: dateKeyOf(start),
      startMin,
      endMin: sameDay ? Math.max(localMinutes(end), startMin + 5) : 24 * 60,
      startsAt: a.starts_at,
      endsAt: a.ends_at,
      status: a.status,
      staffId: a.staff_id,
      resourceId: a.resource_id,
      clientId: a.client?.id ?? "",
      clientName: a.client?.full_name ?? "—",
      clientPhone: a.client?.phone_e164 ?? null,
      agendaNote: a.client?.agenda_note ?? null,
      serviceId: a.service?.id ?? "",
      serviceName: a.service?.name ?? "—",
      specLabel: a.service?.discipline?.short_label ?? "",
      internalNote: a.internal_note,
      allowOverlap: a.allow_overlap,
      priceCents: a.price_cents,
      discountCents: a.discount_cents,
      source: a.source,
      createdAt: a.created_at,
      updatedAt: a.updated_at,
    };
  });

  // Ausências: partidas por dia e cortadas às horas visíveis.
  const blocks: AgendaBlock[] = [];
  for (const t of offRes.data ?? []) {
    const period = parseTstzRange(String(t.period));
    if (!period) continue;
    const pStart = period.start;
    const pEnd = period.end;
    for (const day of range.days) {
      const dayStart = fromLocal(day, "00:00").getTime();
      const dayEnd = dayStart + 24 * 3600 * 1000;
      const s = Math.max(pStart.getTime(), dayStart);
      const e = Math.min(pEnd.getTime(), dayEnd);
      if (e <= s) continue;
      const startMin = Math.max(localMinutes(new Date(s)), DAY_START_MIN);
      const endMin =
        e >= dayEnd
          ? DAY_END_MIN
          : Math.min(localMinutes(new Date(e)), DAY_END_MIN);
      if (endMin <= startMin) continue;
      blocks.push({
        id: `${t.id}-${day}`,
        staffId: t.staff_id,
        resourceId: t.resource_id,
        dateKey: day,
        startMin,
        endMin,
        reason: t.reason,
      });
    }
  }

  return {
    view,
    dateKey,
    todayKey: dateKeyOf(new Date()),
    days: range.days,
    staff,
    resources: (resRes.data ?? []).map((r) => ({
      id: r.id,
      name: r.name,
      capacity: r.capacity,
    })),
    appointments,
    blocks,
    closures: closRes.data ?? [],
    permissions,
    myStaffId,
  };
}

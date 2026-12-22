import "server-only";
import { BLOCK_KIND_LABELS, isBlockKind } from "./blocks";
import { createClient } from "@/lib/supabase/server";
import { tint } from "@/lib/color";
import { loadContacts } from "@/lib/clients/contacts";
import { insuranceHint } from "@/lib/insurance/insurance";
import { packAlertsByClient } from "@/lib/billing/pack-alerts";
import {
  attendanceMap,
  attendanceSerious,
  attendanceText,
} from "@/lib/clients/attendance";
import { dateKeyOf, fromLocal, localMinutes } from "@/lib/time/lisbon";
import { parseTstzRange } from "@/lib/time/pgrange";
import { type AgendaView, viewRange } from "./range";
import {
  type AgendaAppointment,
  type AgendaBlock,
  type AgendaData,
  type AgendaStaff,
  type AppointmentReminder,
} from "./types";
import { visibleHours } from "./visible";
import { DEFAULT_DEADLINES } from "./waitlist";
import { loadWaitlist } from "./waitlist-data";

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

  const [
    perms,
    staffRes,
    resRes,
    apptRes,
    offRes,
    closRes,
    svcRes,
    ssRes,
    srRes,
    prefRes,
    whRes,
    discRes,
    blockRes,
    classRes,
  ] = await Promise.all([
    supabase.rpc("my_permissions"),
    supabase
      .from("staff_members")
      .select(
        "id, display_name, calendar_color, has_agenda, staff_disciplines(discipline:disciplines(short_label, sort))",
      )
      .eq("is_active", true)
      .order("agenda_sort")
      .order("display_name"),
    supabase
      .from("resources")
      .select("id, name, capacity, auto_assign, sort")
      .eq("is_active", true)
      .order("sort"),
    supabase
      .from("appointments")
      .select(
        `id, starts_at, ends_at, status, staff_id, resource_id, internal_note, allow_overlap, series_id,
         price_cents, discount_cents, discount_id, source, created_at, updated_at, client_confirmed_at, standby_at,
         client:clients(id, full_name, agenda_note,
           client_insurances(is_active, valid_until, insurer:insurers(name))),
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
    supabase
      .from("services")
      .select(
        "id, name, duration_min, price_cents, discipline_id, discipline:disciplines(short_label)",
      )
      .eq("is_active", true)
      .order("name"),
    supabase.from("staff_services").select("staff_id, service_id"),
    supabase.from("service_resources").select("service_id, resource_id"),
    supabase
      .from("staff_resource_preferences")
      .select("staff_id, resource_id, rank")
      .order("rank"),
    supabase
      .from("working_hours")
      .select("staff_id, weekday, start_time, end_time"),
    supabase
      .from("discounts")
      .select(
        "id, name, percent, amount_cents, starts_on, ends_on, discipline_id, is_active",
      )
      .eq("is_active", true)
      .order("sort")
      .order("name"),
    // Tempo bloqueado (reunião, tempo pessoal…); a nota vem à parte (privada).
    supabase
      .from("agenda_blocks")
      .select("id, staff_id, period, kind, series_id")
      .overlaps("period", `[${fromIso},${toIso})`),
    // Aulas de Pilates: só para o bloco cinzento de quem também tem agenda própria.
    supabase
      .from("class_sessions")
      .select("id, staff_id, starts_at, ends_at")
      .eq("status", "scheduled")
      .gte("starts_at", fromIso)
      .lt("starts_at", toIso),
  ]);

  for (const r of [
    staffRes,
    resRes,
    apptRes,
    offRes,
    closRes,
    svcRes,
    ssRes,
    srRes,
    prefRes,
    whRes,
    discRes,
    blockRes,
    classRes,
  ]) {
    if (r.error) throw new Error(`Erro ao ler a agenda: ${r.error.code ?? ""}`);
  }

  const permissions = perms.data ?? [];
  const viewAll = permissions.includes("agenda.view_all");

  // Só aparecem como colunas os que têm agenda própria (a receção normalmente não).
  const staff: AgendaStaff[] = (staffRes.data ?? [])
    .filter((s) => s.has_agenda)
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
    .filter((s) => viewAll || s.id === myStaffId);

  // Telefones só para quem tem `clients.contacts` (a BD decide). O estado do
  // lembrete vem de uma função própria (a fila de mensagens está fechada à receção).
  const apptIds = (apptRes.data ?? []).map((a) => a.id);
  const canBook =
    permissions.includes("agenda.manage") ||
    permissions.includes("agenda.manage_own");
  const clientIds = [
    ...new Set((apptRes.data ?? []).map((a) => a.client?.id ?? "")),
  ].filter(Boolean);
  const [contacts, remRes, waitlist, attRes, packRes] = await Promise.all([
    loadContacts(
      supabase,
      (apptRes.data ?? []).map((a) => a.client?.id ?? ""),
    ),
    apptIds.length
      ? supabase.rpc("appointment_reminders", { p_ids: apptIds })
      : Promise.resolve({ data: [] as never[], error: null }),
    // Lista de espera: a agenda sugere quem chamar quando há uma vaga.
    canBook
      ? loadWaitlist(supabase)
      : Promise.resolve({
          entries: [],
          deadlines: DEFAULT_DEADLINES,
          closed: [],
        }),
    // Controlo de faltas (só números; a BD só responde à equipa).
    clientIds.length
      ? supabase.rpc("client_attendance", { p_ids: clientIds })
      : Promise.resolve({ data: [] as never[], error: null }),
    // Packs a acabar ou a expirar (a receção propõe a renovação).
    clientIds.length
      ? supabase.rpc("client_pack_alerts", { p_ids: clientIds })
      : Promise.resolve({ data: [] as never[], error: null }),
  ]);
  const packAlerts = packAlertsByClient(packRes.data, dateKeyOf(new Date()));
  const attendance = attendanceMap(attRes.data);
  const reminders = new Map<string, AppointmentReminder[]>();
  for (const r of remRes.data ?? []) {
    const list = reminders.get(r.appointment_id) ?? [];
    list.push({ channel: r.channel, status: r.status, sentAt: r.sent_at });
    reminders.set(r.appointment_id, list);
  }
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
      clientPhone: contacts.get(a.client?.id ?? "")?.phone ?? null,
      clientEmail: contacts.get(a.client?.id ?? "")?.email ?? null,
      reminders: reminders.get(a.id) ?? [],
      clientConfirmedAt: a.client_confirmed_at,
      standbyAt: a.standby_at,
      agendaNote: a.client?.agenda_note ?? null,
      attendance: attendanceText(attendance.get(a.client?.id ?? "")),
      attendanceSerious: attendanceSerious(attendance.get(a.client?.id ?? "")),
      packAlerts: packAlerts.get(a.client?.id ?? "") ?? [],
      insurance: insuranceHint(
        (a.client?.client_insurances ?? []).map((i) => ({
          id: "",
          insurerId: "",
          insurerName: i.insurer?.name ?? "",
          memberNumber: null,
          validUntil: i.valid_until,
          isActive: i.is_active,
        })),
        dateKeyOf(start),
      ),
      serviceId: a.service?.id ?? "",
      serviceName: a.service?.name ?? "—",
      specLabel: a.service?.discipline?.short_label ?? "",
      internalNote: a.internal_note,
      seriesId: a.series_id,
      allowOverlap: a.allow_overlap,
      priceCents: a.price_cents,
      discountCents: a.discount_cents,
      discountId: a.discount_id,
      source: a.source,
      createdAt: a.created_at,
      updatedAt: a.updated_at,
    };
  });

  // Horas da grelha: 7:00–21:00, alargadas ao horário da equipa visível e às marcações.
  const shown = new Set(staff.map((x) => x.id));
  const hours = visibleHours([
    ...(whRes.data ?? [])
      .filter((r) => shown.has(r.staff_id))
      .map((r) => ({
        startMin: timeToMin(r.start_time),
        endMin: timeToMin(r.end_time),
      })),
    ...appointments.filter((a) => !a.status.startsWith("cancelled")),
  ]);
  const DAY_START_MIN = hours.startMin;
  const DAY_END_MIN = hours.endMin;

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

  // Tempo bloqueado: um bloco por bloqueio (nunca passa da meia-noite), com a nota
  // só para o próprio e o administrador (a BD decide em agenda_block_notes).
  const timeBlocks = blockRes.data ?? [];
  const notes = new Map<string, string>();
  if (timeBlocks.length) {
    const { data } = await supabase.rpc("agenda_block_notes", {
      p_ids: timeBlocks.map((b) => b.id),
    });
    for (const n of data ?? []) notes.set(n.id, n.note);
  }
  for (const b of timeBlocks) {
    const period = parseTstzRange(String(b.period));
    if (!period || !isBlockKind(b.kind)) continue;
    const startMin = Math.max(localMinutes(period.start), DAY_START_MIN);
    const endMin = Math.min(localMinutes(period.end) || 24 * 60, DAY_END_MIN);
    if (endMin <= startMin) continue;
    blocks.push({
      id: b.id,
      staffId: b.staff_id,
      resourceId: null,
      dateKey: dateKeyOf(period.start),
      startMin,
      endMin,
      reason: BLOCK_KIND_LABELS[b.kind],
      kind: "timeblock",
      blockKind: b.kind,
      note: notes.get(b.id) ?? null,
      seriesId: b.series_id,
      realStartMin: localMinutes(period.start),
      realEndMin: localMinutes(period.end) || 24 * 60,
    });
  }

  // Aulas de Pilates de quem tem coluna na agenda: bloco discreto "Pilates" (sem alunos).
  const staffIds = new Set(staff.map((s) => s.id));
  for (const c of classRes.data ?? []) {
    if (!staffIds.has(c.staff_id)) continue;
    const start = new Date(c.starts_at);
    const startMin = Math.max(localMinutes(start), DAY_START_MIN);
    const endMin = Math.min(
      localMinutes(new Date(c.ends_at)) || 24 * 60,
      DAY_END_MIN,
    );
    if (endMin <= startMin) continue;
    blocks.push({
      id: `class-${c.id}`,
      staffId: c.staff_id,
      resourceId: null,
      dateKey: dateKeyOf(start),
      startMin,
      endMin,
      reason: "Pilates",
      kind: "pilates",
    });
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
      autoAssign: r.auto_assign,
      sort: r.sort,
    })),
    appointments,
    blocks,
    closures: closRes.data ?? [],
    permissions,
    myStaffId,
    hours,
    waitlist: { entries: waitlist.entries, deadlines: waitlist.deadlines },
    catalog: {
      services: (svcRes.data ?? []).map((v) => ({
        id: v.id,
        name: v.name,
        durationMin: v.duration_min,
        priceCents: v.price_cents,
        specLabel: v.discipline?.short_label ?? "",
        disciplineId: v.discipline_id,
      })),
      discounts: (discRes.data ?? []).map((d) => ({
        id: d.id,
        name: d.name,
        percent: d.percent,
        amountCents: d.amount_cents,
        startsOn: d.starts_on,
        endsOn: d.ends_on,
        disciplineId: d.discipline_id,
        isActive: d.is_active,
      })),
      staffServices: group(
        ssRes.data ?? [],
        (r) => r.staff_id,
        (r) => r.service_id,
      ),
      serviceRooms: group(
        srRes.data ?? [],
        (r) => r.service_id,
        (r) => r.resource_id,
      ),
      roomPrefs: group(
        prefRes.data ?? [],
        (r) => r.staff_id,
        (r) => r.resource_id,
      ),
      workingHours: (whRes.data ?? []).reduce<
        Record<string, { weekday: number; startMin: number; endMin: number }[]>
      >((acc, r) => {
        (acc[r.staff_id] ??= []).push({
          weekday: r.weekday,
          startMin: timeToMin(r.start_time),
          endMin: timeToMin(r.end_time),
        });
        return acc;
      }, {}),
    },
  };
}

function timeToMin(t: string) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

function group<T>(rows: T[], key: (r: T) => string, value: (r: T) => string) {
  const out: Record<string, string[]> = {};
  for (const r of rows) (out[key(r)] ??= []).push(value(r));
  return out;
}

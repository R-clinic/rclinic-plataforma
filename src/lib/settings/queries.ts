import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseTstzRange } from "@/lib/time/pgrange";
import { setupGaps } from "@/lib/settings/staff";

export type RoleOption = {
  id: string;
  name: string;
  description: string | null;
};
export type DisciplineOption = { id: string; name: string; label: string };

export async function rolesAndDisciplines(): Promise<{
  roles: RoleOption[];
  disciplines: DisciplineOption[];
}> {
  const supabase = await createClient();
  const [r, d] = await Promise.all([
    supabase
      .from("roles")
      .select("id, name, description")
      .order("sort")
      .order("name"),
    supabase
      .from("disciplines")
      .select("id, name, short_label")
      .eq("is_active", true)
      .order("sort"),
  ]);
  return {
    roles: r.data ?? [],
    disciplines: (d.data ?? []).map((x) => ({
      id: x.id,
      name: x.name,
      label: x.short_label,
    })),
  };
}

export type StaffListItem = {
  id: string;
  fullName: string;
  displayName: string;
  email: string;
  roleId: string;
  color: string;
  isActive: boolean;
  hasAccount: boolean;
  disciplines: string[];
  hasAgenda: boolean;
  onlineBooking: boolean;
  agendaSort: number;
  /** O que falta para poder ser marcado (vazio = tudo certo). */
  gaps: string[];
};

export async function listStaff(): Promise<StaffListItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("staff_members")
    .select(
      "id, full_name, display_name, email, role_id, calendar_color, is_active, user_id, has_agenda, online_booking, agenda_sort, staff_disciplines(discipline:disciplines(short_label)), staff_services(count), working_hours(count)",
    )
    .order("is_active", { ascending: false })
    .order("agenda_sort")
    .order("display_name");
  if (error) throw new Error(`Erro ao ler a equipa: ${error.code ?? ""}`);
  return (data ?? []).map((s) => ({
    id: s.id,
    fullName: s.full_name,
    displayName: s.display_name,
    email: s.email,
    roleId: s.role_id,
    color: s.calendar_color,
    isActive: s.is_active,
    hasAccount: s.user_id !== null,
    hasAgenda: s.has_agenda,
    onlineBooking: s.online_booking,
    agendaSort: s.agenda_sort,
    disciplines: s.staff_disciplines
      .map((d) => d.discipline?.short_label)
      .filter((x): x is string => !!x),
    gaps: setupGaps({
      isActive: s.is_active,
      hasAgenda: s.has_agenda,
      disciplines: s.staff_disciplines.length,
      services: s.staff_services[0]?.count ?? 0,
      hours: s.working_hours[0]?.count ?? 0,
    }),
  }));
}

export type StaffDetail = {
  id: string;
  fullName: string;
  displayName: string;
  email: string;
  roleId: string;
  color: string;
  isActive: boolean;
  userId: string | null;
  disciplines: string[];
  hasAgenda: boolean;
  onlineBooking: boolean;
  agendaSort: number;
  professionalId: string | null;
  /** Estado da conta de acesso (só com a chave secreta configurada). */
  account: "none" | "invited" | "active" | "unknown";
};

export async function getStaffDetail(id: string): Promise<StaffDetail | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("staff_members")
    .select(
      "id, full_name, display_name, email, role_id, calendar_color, is_active, user_id, has_agenda, online_booking, agenda_sort, professional_id, staff_disciplines(discipline_id)",
    )
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;

  let account: StaffDetail["account"] = data.user_id ? "unknown" : "none";
  const admin = data.user_id ? createAdminClient() : null;
  if (admin && data.user_id) {
    const { data: u } = await admin.auth.admin.getUserById(data.user_id);
    if (u?.user) account = u.user.last_sign_in_at ? "active" : "invited";
  }

  return {
    id: data.id,
    fullName: data.full_name,
    displayName: data.display_name,
    email: data.email,
    roleId: data.role_id,
    color: data.calendar_color,
    isActive: data.is_active,
    userId: data.user_id,
    hasAgenda: data.has_agenda,
    onlineBooking: data.online_booking,
    agendaSort: data.agenda_sort,
    professionalId: data.professional_id,
    disciplines: data.staff_disciplines.map((d) => d.discipline_id),
    account,
  };
}

export type StaffExtras = {
  hours: { weekday: number; start: string; end: string }[];
  timeOff: { id: string; from: string; to: string; reason: string }[];
  services: { id: string; name: string; discipline: string }[];
  rooms: { id: string; name: string }[];
  myServices: string[];
  myRooms: string[];
  permissions: { code: string; description: string }[];
  rolePermissions: Record<string, string[]>;
  overrides: Record<string, boolean>;
};

/** Horário, ausências, serviços, salas e permissões de um membro da equipa. */
export async function getStaffExtras(id: string): Promise<StaffExtras> {
  const supabase = await createClient();
  const now = new Date().toISOString();
  const [wh, to, svc, rooms, ss, prefs, perms, rp, ov] = await Promise.all([
    supabase
      .from("working_hours")
      .select("weekday, start_time, end_time")
      .eq("staff_id", id)
      .order("weekday")
      .order("start_time"),
    supabase
      .from("time_off")
      .select("id, period, reason")
      .eq("staff_id", id)
      .overlaps("period", `[${now},infinity)`),
    supabase
      .from("services")
      .select("id, name, discipline:disciplines(name, sort)")
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("resources")
      .select("id, name")
      .eq("is_active", true)
      .order("sort"),
    supabase.from("staff_services").select("service_id").eq("staff_id", id),
    supabase
      .from("staff_resource_preferences")
      .select("resource_id, rank")
      .eq("staff_id", id)
      .order("rank"),
    supabase.from("permissions").select("code, description").order("code"),
    supabase.from("role_permissions").select("role_id, permission_code"),
    supabase
      .from("staff_permission_overrides")
      .select("permission_code, granted")
      .eq("staff_id", id),
  ]);
  const rolePermissions: Record<string, string[]> = {};
  for (const r of rp.data ?? [])
    (rolePermissions[r.role_id] ??= []).push(r.permission_code);

  return {
    hours: (wh.data ?? []).map((h) => ({
      weekday: h.weekday,
      start: h.start_time.slice(0, 5),
      end: h.end_time.slice(0, 5),
    })),
    timeOff: (to.data ?? [])
      .map((t) => {
        const r = parseTstzRange(String(t.period));
        return r
          ? {
              id: t.id,
              from: r.start.toISOString(),
              to: r.end.toISOString(),
              reason: t.reason,
            }
          : null;
      })
      .filter((t): t is NonNullable<typeof t> => t !== null)
      .sort((a, b) => a.from.localeCompare(b.from)),
    services: (svc.data ?? [])
      .map((s) => ({
        id: s.id,
        name: s.name,
        discipline: s.discipline?.name ?? "",
        sort: s.discipline?.sort ?? 0,
      }))
      .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name))
      .map((s) => ({ id: s.id, name: s.name, discipline: s.discipline })),
    rooms: rooms.data ?? [],
    myServices: (ss.data ?? []).map((s) => s.service_id),
    myRooms: (prefs.data ?? []).map((p) => p.resource_id),
    permissions: perms.data ?? [],
    rolePermissions,
    overrides: Object.fromEntries(
      (ov.data ?? []).map((o) => [o.permission_code, o.granted]),
    ),
  };
}

export type ServiceListItem = {
  id: string;
  name: string;
  discipline: string;
  durationMin: number;
  priceCents: number;
  isActive: boolean;
  rooms: number;
  staff: number;
};

export async function listServices(): Promise<ServiceListItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("services")
    .select(
      "id, name, duration_min, price_cents, is_active, discipline:disciplines(name, sort), service_resources(resource_id), staff_services(staff_id)",
    )
    .order("name");
  if (error) throw new Error(`Erro ao ler serviços: ${error.code ?? ""}`);
  return (data ?? [])
    .map((s) => ({
      id: s.id,
      name: s.name,
      discipline: s.discipline?.name ?? "",
      sort: s.discipline?.sort ?? 0,
      durationMin: s.duration_min,
      priceCents: s.price_cents,
      isActive: s.is_active,
      rooms: s.service_resources.length,
      staff: s.staff_services.length,
    }))
    .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name))
    .map((s) => ({
      id: s.id,
      name: s.name,
      discipline: s.discipline,
      durationMin: s.durationMin,
      priceCents: s.priceCents,
      isActive: s.isActive,
      rooms: s.rooms,
      staff: s.staff,
    }));
}

export type ServiceDetail = {
  id: string;
  disciplineId: string;
  name: string;
  durationMin: number;
  bufferMin: number;
  priceCents: number;
  maxParallel: number;
  onlineBooking: string;
  requiresConfirmation: boolean;
  insuranceCode: string | null;
  isActive: boolean;
  rooms: string[];
  staff: string[];
};

export async function getService(id: string): Promise<ServiceDetail | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("services")
    .select(
      "id, discipline_id, name, duration_min, buffer_min, price_cents, max_parallel, online_booking, requires_confirmation, insurance_code, is_active, service_resources(resource_id), staff_services(staff_id)",
    )
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  return {
    id: data.id,
    disciplineId: data.discipline_id,
    name: data.name,
    durationMin: data.duration_min,
    bufferMin: data.buffer_min,
    priceCents: data.price_cents,
    maxParallel: data.max_parallel,
    onlineBooking: data.online_booking,
    requiresConfirmation: data.requires_confirmation,
    insuranceCode: data.insurance_code,
    isActive: data.is_active,
    rooms: data.service_resources.map((r) => r.resource_id),
    staff: data.staff_services.map((s) => s.staff_id),
  };
}

export type RoomItem = {
  id: string;
  name: string;
  type: string;
  capacity: number;
  autoAssign: boolean;
  isActive: boolean;
  sort: number;
};

export async function listRooms(): Promise<RoomItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("resources")
    .select("id, name, type, capacity, auto_assign, is_active, sort")
    .order("sort")
    .order("name");
  if (error) throw new Error(`Erro ao ler salas: ${error.code ?? ""}`);
  return (data ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    type: r.type,
    capacity: r.capacity,
    autoAssign: r.auto_assign,
    isActive: r.is_active,
    sort: r.sort,
  }));
}

export async function listClosures(
  fromDay: string,
): Promise<{ day: string; reason: string; holiday: boolean }[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("clinic_closures")
    .select("day, reason, holiday")
    .gte("day", fromDay)
    .order("day");
  return data ?? [];
}

/** Fechar sozinho nos feriados nacionais? */
export async function loadAutoHolidays(): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("closure_settings")
    .select("auto_national_holidays")
    .maybeSingle();
  return data?.auto_national_holidays ?? false;
}

/** Todos os descontos (ativos primeiro). */
export async function listDiscounts(): Promise<
  import("./discounts").Discount[]
> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("discounts")
    .select(
      "id, name, percent, amount_cents, starts_on, ends_on, discipline_id, is_active",
    )
    .order("is_active", { ascending: false })
    .order("sort")
    .order("name");
  return (data ?? []).map((d) => ({
    id: d.id,
    name: d.name,
    percent: d.percent,
    amountCents: d.amount_cents,
    startsOn: d.starts_on,
    endsOn: d.ends_on,
    disciplineId: d.discipline_id,
    isActive: d.is_active,
  }));
}

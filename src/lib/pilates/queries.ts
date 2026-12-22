import "server-only";
import { loadContacts } from "@/lib/clients/contacts";
import { createClient } from "@/lib/supabase/server";
import { addDays, fromLocal } from "@/lib/time/lisbon";
import {
  isActiveStatus,
  type EnrollmentKind,
  type EnrollmentStatus,
} from "./labels";

export type WeekSession = {
  id: string;
  startsAt: string;
  endsAt: string;
  name: string;
  room: string;
  instructor: string;
  capacity: number;
  booked: number;
  cancelled: boolean;
  staffId: string;
  resourceId: string | null;
  /** Cor do instrutor (a mesma da agenda). */
  color: string;
};

const one = <T>(v: T | T[] | null): T | null =>
  Array.isArray(v) ? (v[0] ?? null) : v;

/** Gera as aulas que faltam (8 semanas à frente) e devolve os problemas. */
export async function ensureSessions() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("pilates_ensure_sessions");
  return (data ?? []).map((p) => ({
    day: p.day,
    problem: p.problem,
    templateId: p.template_id,
  }));
}

export async function loadWeek(monday: string): Promise<WeekSession[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("class_sessions")
    .select(
      "id, starts_at, ends_at, capacity, status, staff_id, resource_id, template:class_templates(name), service:services(name), room:resources(name), staff:staff_members(display_name, calendar_color), class_enrollments(status)",
    )
    .gte("starts_at", fromLocal(monday).toISOString())
    .lt("starts_at", fromLocal(addDays(monday, 7)).toISOString())
    .order("starts_at");
  if (error) throw new Error(`Erro ao ler as aulas: ${error.code ?? ""}`);
  return (data ?? []).map((s) => ({
    id: s.id,
    startsAt: s.starts_at,
    endsAt: s.ends_at,
    name: one(s.template)?.name ?? one(s.service)?.name ?? "Aula",
    room: one(s.room)?.name ?? "",
    instructor: one(s.staff)?.display_name ?? "",
    capacity: s.capacity,
    booked: (s.class_enrollments ?? []).filter((e) =>
      isActiveStatus(e.status as EnrollmentStatus),
    ).length,
    cancelled: s.status === "cancelled",
    staffId: s.staff_id,
    resourceId: s.resource_id,
    color: one(s.staff)?.calendar_color ?? "#083050",
  }));
}

export type SessionDetail = {
  id: string;
  startsAt: string;
  endsAt: string;
  name: string;
  room: string;
  staffId: string;
  serviceId: string;
  instructor: string;
  capacity: number;
  roomCapacity: number;
  cancelled: boolean;
  cancelReason: string | null;
  templateId: string | null;
  enrollments: {
    id: string;
    clientId: string;
    clientName: string;
    phone: string | null;
    kind: EnrollmentKind;
    status: EnrollmentStatus;
    /** Confirmou pelo link do lembrete. */
    confirmedAt: string | null;
  }[];
  waitlist: {
    id: string;
    clientName: string;
    status: "waiting" | "offered";
    offerExpiresAt: string | null;
  }[];
};

export async function loadSession(id: string): Promise<SessionDetail | null> {
  const supabase = await createClient();
  const { data: s } = await supabase
    .from("class_sessions")
    .select(
      "id, starts_at, ends_at, capacity, status, cancel_reason, template_id, staff_id, service_id, template:class_templates(name), service:services(name), room:resources(name, capacity), staff:staff_members(display_name)",
    )
    .eq("id", id)
    .maybeSingle();
  if (!s) return null;
  const [{ data: enr }, { data: wl }] = await Promise.all([
    supabase
      .from("class_enrollments")
      .select(
        "id, kind, status, client_confirmed_at, client:clients(id, full_name)",
      )
      .eq("session_id", id)
      .order("created_at"),
    supabase
      .from("waitlist_entries")
      .select("id, status, offer_expires_at, client:clients(full_name)")
      .eq("session_id", id)
      .in("status", ["waiting", "offered"])
      .order("created_at"),
  ]);
  const contacts = await loadContacts(
    supabase,
    (enr ?? []).map((e) => one(e.client)?.id ?? ""),
  );
  const room = one(s.room);
  return {
    id: s.id,
    startsAt: s.starts_at,
    endsAt: s.ends_at,
    name: one(s.template)?.name ?? one(s.service)?.name ?? "Aula",
    room: room?.name ?? "",
    roomCapacity: room?.capacity ?? s.capacity,
    staffId: s.staff_id,
    serviceId: s.service_id,
    instructor: one(s.staff)?.display_name ?? "",
    capacity: s.capacity,
    cancelled: s.status === "cancelled",
    cancelReason: s.cancel_reason,
    templateId: s.template_id,
    enrollments: (enr ?? []).map((e) => ({
      id: e.id,
      clientId: one(e.client)?.id ?? "",
      clientName: one(e.client)?.full_name ?? "—",
      phone: contacts.get(one(e.client)?.id ?? "")?.phone ?? null,
      kind: e.kind as EnrollmentKind,
      status: e.status as EnrollmentStatus,
      confirmedAt: e.client_confirmed_at,
    })),
    waitlist: (wl ?? []).map((w) => ({
      id: w.id,
      clientName: one(w.client)?.full_name ?? "—",
      status: w.status as "waiting" | "offered",
      offerExpiresAt: w.offer_expires_at,
    })),
  };
}

export type Option = { id: string; name: string };

/** Serviços de Pilates, quem os dá e os estúdios (para as turmas). */
export async function loadTemplateOptions() {
  const supabase = await createClient();
  const [{ data: svc }, { data: rooms }] = await Promise.all([
    supabase
      .from("services")
      .select(
        "id, name, duration_min, staff_services(staff:staff_members(id, display_name, is_active))",
      )
      .eq("discipline_id", "pilates")
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("resources")
      .select("id, name, capacity, type")
      .eq("is_active", true)
      .order("sort"),
  ]);
  return {
    services: (svc ?? []).map((s) => ({
      id: s.id,
      name: s.name,
      durationMin: s.duration_min,
      staff: (s.staff_services ?? [])
        .map((x) => one(x.staff))
        .filter(
          (x): x is { id: string; display_name: string; is_active: boolean } =>
            !!x && x.is_active,
        )
        .map((x) => ({ id: x.id, name: x.display_name })),
    })),
    rooms: (rooms ?? [])
      .sort((a, b) => Number(b.type === "studio") - Number(a.type === "studio"))
      .map((r) => ({ id: r.id, name: r.name, capacity: r.capacity })),
  };
}

export type TemplateView = {
  id: string;
  name: string;
  serviceId: string;
  staffId: string;
  resourceId: string;
  weekday: number;
  startTime: string;
  durationMin: number;
  capacity: number;
  opensDaysBefore: number | null;
  startsOn: string;
  endsOn: string | null;
  isActive: boolean;
  instructor: string;
  room: string;
  members: {
    id: string;
    clientName: string;
    startsOn: string;
    endsOn: string | null;
  }[];
  waitlist: {
    id: string;
    clientName: string;
    status: "waiting" | "offered";
    offerExpiresAt: string | null;
  }[];
};

export async function loadTemplates(today: string): Promise<TemplateView[]> {
  const supabase = await createClient();
  const [{ data: t, error }, { data: wl }] = await Promise.all([
    supabase
      .from("class_templates")
      .select(
        "*, staff:staff_members(display_name), room:resources(name), class_memberships(id, starts_on, ends_on, client:clients(full_name))",
      )
      .order("is_active", { ascending: false })
      .order("weekday")
      .order("start_time"),
    supabase
      .from("waitlist_entries")
      .select(
        "id, template_id, status, offer_expires_at, client:clients(full_name)",
      )
      .not("template_id", "is", null)
      .in("status", ["waiting", "offered"])
      .order("created_at"),
  ]);
  if (error) throw new Error(`Erro ao ler as turmas: ${error.code ?? ""}`);
  return (t ?? []).map((x) => ({
    id: x.id,
    name: x.name,
    serviceId: x.service_id,
    staffId: x.staff_id,
    resourceId: x.resource_id,
    weekday: x.weekday,
    startTime: x.start_time.slice(0, 5),
    durationMin: x.duration_min,
    capacity: x.capacity,
    opensDaysBefore: x.opens_days_before,
    startsOn: x.starts_on,
    endsOn: x.ends_on,
    isActive: x.is_active,
    instructor: one(x.staff)?.display_name ?? "",
    room: one(x.room)?.name ?? "",
    members: (x.class_memberships ?? [])
      .filter((m) => !m.ends_on || m.ends_on >= today)
      .map((m) => ({
        id: m.id,
        clientName: one(m.client)?.full_name ?? "—",
        startsOn: m.starts_on,
        endsOn: m.ends_on,
      }))
      .sort((a, b) => a.clientName.localeCompare(b.clientName, "pt")),
    waitlist: (wl ?? [])
      .filter((w) => w.template_id === x.id)
      .map((w) => ({
        id: w.id,
        clientName: one(w.client)?.full_name ?? "—",
        status: w.status as "waiting" | "offered",
        offerExpiresAt: w.offer_expires_at,
      })),
  }));
}

export type ClientPilates = {
  memberships: {
    id: string;
    template: string;
    startsOn: string;
    endsOn: string | null;
  }[];
  credits: { grantId: number; expiresAt: string; note: string | null }[];
  upcoming: {
    id: string;
    sessionId: string;
    startsAt: string;
    name: string;
    kind: EnrollmentKind;
  }[];
};

/** Pilates na ficha do cliente (só para quem trata do Pilates). */
export async function loadClientPilates(
  clientId: string,
  today: string,
): Promise<ClientPilates> {
  const supabase = await createClient();
  const [{ data: m }, { data: c }, { data: e }] = await Promise.all([
    supabase
      .from("class_memberships")
      .select("id, starts_on, ends_on, template:class_templates(name)")
      .eq("client_id", clientId)
      .or(`ends_on.is.null,ends_on.gte.${today}`)
      .order("starts_on"),
    supabase.rpc("pilates_client_credits", { p_client: clientId }),
    supabase
      .from("class_enrollments")
      .select(
        "id, kind, session:class_sessions!inner(id, starts_at, template:class_templates(name))",
      )
      .eq("client_id", clientId)
      .eq("status", "booked")
      .gte("session.starts_at", new Date().toISOString())
      .limit(20),
  ]);
  return {
    memberships: (m ?? []).map((x) => ({
      id: x.id,
      template: one(x.template)?.name ?? "Turma",
      startsOn: x.starts_on,
      endsOn: x.ends_on,
    })),
    credits: (c ?? []).map((x) => ({
      grantId: x.grant_id,
      expiresAt: x.expires_at,
      note: x.note,
    })),
    upcoming: (e ?? [])
      .map((x) => {
        const s = one(x.session);
        return {
          id: x.id,
          sessionId: s?.id ?? "",
          startsAt: s?.starts_at ?? "",
          name: one(s?.template ?? null)?.name ?? "Aula",
          kind: x.kind as EnrollmentKind,
        };
      })
      .filter((x) => x.startsAt)
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
      .slice(0, 8),
  };
}

/** Artigos do Pilates (preçário), pela ordem das Definições. */
export async function listPilatesProducts({ activeOnly = false } = {}): Promise<
  import("./products").PilatesProduct[]
> {
  const supabase = await createClient();
  let q = supabase
    .from("pilates_products")
    .select("id, kind, classes_per_week, name, price_cents, is_active, sort")
    .order("is_active", { ascending: false })
    .order("sort")
    .order("name");
  if (activeOnly) q = q.eq("is_active", true);
  const { data } = await q;
  return (data ?? []).map((p) => ({
    id: p.id,
    kind: p.kind,
    classesPerWeek: p.classes_per_week,
    name: p.name,
    priceCents: p.price_cents,
    isActive: p.is_active,
    sort: p.sort,
  }));
}

/** O que a mensalidade do cliente devia ser, segundo os lugares fixos (null = sem acesso). */
export async function loadPlanSuggestion(
  clientId: string,
): Promise<import("./products").PlanSuggestion | null> {
  const supabase = await createClient();
  const [{ data, error }, { data: client }] = await Promise.all([
    supabase.rpc("pilates_plan_check", { p_client: clientId }),
    supabase
      .from("clients")
      .select("full_name")
      .eq("id", clientId)
      .maybeSingle(),
  ]);
  const r = data?.[0];
  if (error || !r) return null;
  return {
    clientId,
    clientName: client?.full_name ?? "O cliente",
    spots: r.spots,
    planId: r.plan_id,
    planClasses: r.plan_classes,
    planPriceCents: r.plan_price_cents,
    planEndsOn: r.plan_ends_on,
    productId: r.product_id,
    productName: r.product_name,
    productPriceCents: r.product_price_cents,
    suggestFrom: r.suggest_from,
    action: r.action as import("./products").PlanSuggestion["action"],
  };
}

import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { EnrollmentKind } from "@/lib/pilates/labels";

export type PortalPilates = {
  trialUsed: boolean;
  hasFixed: boolean;
  noticeHours: number;
  mine: {
    id: string;
    startsAt: string;
    name: string;
    room: string;
    instructor: string;
    kind: EnrollmentKind;
    onTimeUntil: string;
  }[];
  credits: string[];
  waitlist: {
    id: string;
    status: "waiting" | "offered";
    offerExpiresAt: string | null;
    startsAt: string | null;
    name: string | null;
  }[];
  /** A mensalidade do próprio (sem o motivo do preço especial) e os meses à volta de hoje. */
  plan: PortalPlan | null;
  sessions: {
    id: string;
    startsAt: string;
    name: string;
    room: string;
    instructor: string;
    freeSpots: number;
    isOpen: boolean;
    enrolled: boolean;
    waiting: boolean;
    canMakeup: boolean;
  }[];
};

export type PortalPlan = {
  current: {
    name: string;
    priceCents: number;
    startsOn: string;
    endsOn: string | null;
  } | null;
  next: { name: string; priceCents: number; startsOn: string } | null;
  months: {
    month: string;
    priceCents: number;
    status: "paid" | "due" | "upcoming";
  }[];
};

type PlanJson = {
  plan: {
    name: string;
    price_cents: number;
    starts_on: string;
    ends_on: string | null;
  } | null;
  next: { name: string; price_cents: number; starts_on: string } | null;
  months: {
    month: string;
    price_cents: number;
    status: "paid" | "due" | "upcoming";
  }[];
};

function toPlan(j: PlanJson | null): PortalPlan | null {
  if (!j || (!j.plan && !j.next && !j.months?.length)) return null;
  return {
    current: j.plan
      ? {
          name: j.plan.name,
          priceCents: j.plan.price_cents,
          startsOn: j.plan.starts_on,
          endsOn: j.plan.ends_on,
        }
      : null,
    next: j.next
      ? {
          name: j.next.name,
          priceCents: j.next.price_cents,
          startsOn: j.next.starts_on,
        }
      : null,
    months: (j.months ?? []).map((m) => ({
      month: m.month,
      priceCents: m.price_cents,
      status: m.status,
    })),
  };
}

/** Tudo o que o cliente vê na página de Pilates (só dele, pelas funções portal_pilates_*). */
export async function loadPortalPilates(
  from: string,
  to: string,
): Promise<PortalPilates | null> {
  const supabase = await createClient();
  const status = await supabase.rpc("portal_pilates_status");
  if (status.error) return null;
  // A lista de espera primeiro: atualiza ofertas que expiraram antes de mostrar as aulas.
  const wl = await supabase.rpc("portal_pilates_waitlist");
  const [mine, credits, sessions, plan] = await Promise.all([
    supabase.rpc("portal_pilates_mine"),
    supabase.rpc("portal_pilates_credits"),
    supabase.rpc("portal_pilates_sessions", { p_from: from, p_to: to }),
    supabase.rpc("portal_pilates_plan"),
  ]);
  const st = status.data?.[0];
  return {
    trialUsed: st?.trial_used ?? true,
    hasFixed: st?.has_fixed ?? false,
    noticeHours: st?.cancel_notice_hours ?? 24,
    mine: (mine.data ?? []).map((m) => ({
      id: m.enrollment_id,
      startsAt: m.starts_at,
      name: m.class_name,
      room: m.room,
      instructor: m.instructor,
      kind: m.kind as EnrollmentKind,
      onTimeUntil: m.on_time_until,
    })),
    credits: (credits.data ?? []).map((c) => c.expires_at),
    plan: toPlan((plan.data as unknown as PlanJson | null) ?? null),
    waitlist: (wl.data ?? []).map((w) => ({
      id: w.entry_id,
      status: w.status as "waiting" | "offered",
      offerExpiresAt: w.offer_expires_at,
      startsAt: w.session_starts_at,
      name: w.class_name,
    })),
    sessions: (sessions.data ?? []).map((s) => ({
      id: s.session_id,
      startsAt: s.starts_at,
      name: s.class_name,
      room: s.room,
      instructor: s.instructor,
      freeSpots: s.free_spots,
      isOpen: s.is_open,
      enrolled: s.enrolled,
      waiting: s.waiting,
      canMakeup: s.can_makeup,
    })),
  };
}

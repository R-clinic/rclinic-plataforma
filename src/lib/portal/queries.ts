import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { AppointmentStatus } from "@/lib/agenda/types";

export type PortalService = {
  id: string;
  name: string;
  discipline: string;
  durationMin: number;
  priceCents: number;
  requiresConfirmation: boolean;
  staff: { id: string; name: string }[];
};

export async function portalServices(): Promise<PortalService[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("portal_services");
  return (data ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    discipline: s.discipline,
    durationMin: s.duration_min,
    priceCents: s.price_cents,
    requiresConfirmation: s.requires_confirmation,
    staff: Array.isArray(s.staff)
      ? (s.staff as { id: string; name: string }[])
      : [],
  }));
}

export type PortalAppointment = {
  id: string;
  startsAt: string;
  endsAt: string;
  status: AppointmentStatus;
  serviceId: string;
  serviceName: string;
  staffName: string;
  canChange: boolean;
};

export async function myAppointments(): Promise<PortalAppointment[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("portal_my_appointments");
  return (data ?? []).map((a) => ({
    id: a.id,
    startsAt: a.starts_at,
    endsAt: a.ends_at,
    status: a.status,
    serviceId: a.service_id,
    serviceName: a.service_name,
    staffName: a.staff_name,
    canChange: a.can_change,
  }));
}

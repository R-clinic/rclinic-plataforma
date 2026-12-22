import { formatHour, formatShortDateTime } from "@/lib/time/format";
import { dateKeyOf } from "@/lib/time/lisbon";
import type { AppointmentStatus } from "./types";

/**
 * «Abrir marcação» a partir da ficha do cliente ou da ficha clínica: leva à agenda
 * no dia da marcação, com a janela da marcação já aberta.
 */
export function appointmentHref(id: string): string {
  return `/agenda?marcacao=${id}`;
}

export type OpenCandidate = {
  id: string;
  startsAt: string;
  endsAt: string;
  status: AppointmentStatus;
};

const CANCELLED: AppointmentStatus[] = ["cancelled_on_time", "cancelled_late"];

/**
 * Que marcação abrir: a de hoje que está a decorrer ou é a seguinte; se as de hoje
 * já acabaram, a última de hoje (para fechar, pagar ou emitir uma declaração); sem
 * nada hoje, a próxima. Canceladas nunca. Sem nenhuma → `null` (fica «Nova marcação»).
 */
export function pickCurrentAppointment<T extends OpenCandidate>(
  appts: T[],
  now: Date,
): { appt: T; today: boolean } | null {
  const today = dateKeyOf(now);
  const valid = appts
    .filter((a) => !CANCELLED.includes(a.status))
    .filter((a) => dateKeyOf(new Date(a.startsAt)) >= today)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const todays = valid.filter((a) => dateKeyOf(new Date(a.startsAt)) === today);
  const t = now.getTime();
  const current =
    todays.find((a) => new Date(a.endsAt).getTime() > t) ?? todays.at(-1);
  if (current) return { appt: current, today: true };
  const next = valid.find((a) => new Date(a.startsAt).getTime() > t);
  return next ? { appt: next, today: false } : null;
}

/** Texto do botão: «Abrir marcação · hoje 10:30» ou «Abrir marcação · 24/12, 10:30». */
export function openAppointmentLabel(startsAt: string, today: boolean): string {
  return `Abrir marcação · ${today ? `hoje ${formatHour(startsAt)}` : formatShortDateTime(startsAt)}`;
}

import { fromLocal, isDateKey } from "@/lib/time/lisbon";

/**
 * Regras do formulário de marcação (o servidor volta a validar, e a base de
 * dados tem a palavra final sobre conflitos e horários).
 */
export type BookingInput = {
  clientId: string;
  serviceId: string;
  staffId: string;
  resourceId: string | null;
  dateKey: string;
  time: string; // "HH:MM", hora de Lisboa
  internalNote: string;
  allowOverlap: boolean;
  allowOutsideHours: boolean;
  /** Desconto escolhido (o valor é calculado na BD). */
  discountId: string | null;
  /** Stand-by: guarda a hora até o cliente confirmar (nada é enviado ao cliente). */
  standby: boolean;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID.test(v);
}

export function isTime(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{2}:\d{2}$/.test(v)) return false;
  const [h, m] = v.split(":").map(Number);
  return h >= 0 && h <= 23 && m >= 0 && m <= 59;
}

export type ParseResult =
  | { ok: true; value: BookingInput }
  | { ok: false; errors: Partial<Record<keyof BookingInput, string>> };

export function parseBookingInput(raw: Record<string, unknown>): ParseResult {
  const errors: Partial<Record<keyof BookingInput, string>> = {};
  if (!isUuid(raw.clientId)) errors.clientId = "Escolhe o cliente.";
  if (!isUuid(raw.serviceId)) errors.serviceId = "Escolhe o serviço.";
  if (!isUuid(raw.staffId)) errors.staffId = "Escolhe o profissional.";
  const resourceId =
    raw.resourceId === "" || raw.resourceId == null ? null : raw.resourceId;
  if (resourceId !== null && !isUuid(resourceId))
    errors.resourceId = "Sala inválida.";
  if (typeof raw.dateKey !== "string" || !isDateKey(raw.dateKey))
    errors.dateKey = "Escolhe o dia.";
  if (!isTime(raw.time)) errors.time = "Escolhe a hora.";
  const discountId =
    raw.discountId === "" || raw.discountId == null ? null : raw.discountId;
  if (discountId !== null && !isUuid(discountId))
    errors.discountId = "Desconto inválido.";
  const note =
    typeof raw.internalNote === "string" ? raw.internalNote.trim() : "";
  if (note.length > 1000)
    errors.internalNote = "A nota pode ter no máximo 1000 caracteres.";

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      clientId: raw.clientId as string,
      serviceId: raw.serviceId as string,
      staffId: raw.staffId as string,
      resourceId: resourceId as string | null,
      dateKey: raw.dateKey as string,
      time: raw.time as string,
      internalNote: note,
      allowOverlap: raw.allowOverlap === true,
      allowOutsideHours: raw.allowOutsideHours === true,
      discountId: discountId as string | null,
      standby: raw.standby === true,
    },
  };
}

/** Início e fim reais (ISO) de uma marcação, a partir do dia e hora de Lisboa. */
export function bookingTimes(
  dateKey: string,
  time: string,
  durationMin: number,
) {
  const start = fromLocal(dateKey, time);
  const end = new Date(start.getTime() + durationMin * 60_000);
  return { startsAt: start.toISOString(), endsAt: end.toISOString() };
}

/**
 * Vários serviços seguidos: cada um começa quando o anterior acaba.
 * Devolve a hora de início de cada um ("HH:MM"), ou `null` se passar da meia-noite.
 */
export function chainStarts(
  time: string,
  durations: number[],
): string[] | null {
  if (!isTime(time)) return null;
  const [h, m] = time.split(":").map(Number);
  let min = h * 60 + m;
  const out: string[] = [];
  for (const d of durations) {
    if (!Number.isInteger(d) || d <= 0) return null;
    if (min + d > 24 * 60) return null;
    out.push(
      `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`,
    );
    min += d;
  }
  return out;
}

/** Hora de fim para mostrar no formulário ("10:45"). */
export function endTimeLabel(time: string, durationMin: number): string {
  if (!isTime(time)) return "";
  const [h, m] = time.split(":").map(Number);
  const total = h * 60 + m + durationMin;
  const hh = Math.floor(total / 60) % 24;
  return `${String(hh).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/**
 * Sala sugerida: entre as salas onde o serviço pode ser feito, a primeira
 * livre seguindo as preferências do profissional (gabinete fixo primeiro);
 * depois as outras salas com atribuição automática. `busy` = salas ocupadas
 * nesse horário (o servidor confirma).
 */
export function suggestResource(opts: {
  allowed: { id: string; autoAssign: boolean; sort: number }[];
  preferences: string[];
  busy: Set<string>;
}): string | null {
  const allowedIds = new Set(opts.allowed.map((r) => r.id));
  for (const id of opts.preferences) {
    if (allowedIds.has(id) && !opts.busy.has(id)) return id;
  }
  const auto = [...opts.allowed]
    .filter((r) => r.autoAssign && !opts.busy.has(r.id))
    .sort((a, b) => a.sort - b.sort);
  return auto[0]?.id ?? null;
}

/** Arredonda um minuto do dia ao intervalo da grelha (para cliques na agenda). */
export function snapMinutes(min: number, step: number): number {
  return Math.max(0, Math.min(24 * 60 - step, Math.floor(min / step) * step));
}

/**
 * A marcação cabe no horário do profissional nesse dia? (O servidor e a base de
 * dados voltam a verificar; isto serve só para avisar antes.)
 * Devolve o horário desse dia para mostrar no aviso.
 */
export function hoursCheck(
  hours: { weekday: number; startMin: number; endMin: number }[],
  weekday: number,
  startMin: number,
  durationMin: number,
): { inside: boolean; today: { startMin: number; endMin: number }[] } {
  const today = hours
    .filter((h) => h.weekday === weekday)
    .sort((a, b) => a.startMin - b.startMin);
  const end = startMin + durationMin;
  return {
    inside: today.some((h) => h.startMin <= startMin && h.endMin >= end),
    today: today.map(({ startMin: s, endMin: e }) => ({
      startMin: s,
      endMin: e,
    })),
  };
}

import { parseEurosToCents } from "@/lib/money";
import { isDateKey } from "@/lib/time/lisbon";

export const ONLINE_BOOKING = {
  staff_only: "Só pela equipa",
  existing_clients: "Só quem já é cliente (já teve sessões)",
  everyone: "Qualquer pessoa (portal)",
} as const;
export type OnlineBooking = keyof typeof ONLINE_BOOKING;

export const RESOURCE_TYPES = {
  treatment_room: "Gabinete",
  studio: "Estúdio",
  gym: "Ginásio",
  sauna: "Sauna",
  other: "Outro",
} as const;
export type ResourceType = keyof typeof RESOURCE_TYPES;

export type ServiceFormInput = {
  disciplineId: string;
  name: string;
  durationMin: string;
  bufferMin: string;
  price: string;
  maxParallel: string;
  /** Código do serviço para os seguros (opcional; vai na declaração para reembolso). */
  insuranceCode?: string;
  onlineBooking: string;
  requiresConfirmation: boolean;
  isActive: boolean;
};

export type ServiceRow = {
  discipline_id: string;
  name: string;
  duration_min: number;
  buffer_min: number;
  price_cents: number;
  max_parallel: number;
  insurance_code: string | null;
  online_booking: OnlineBooking;
  requires_confirmation: boolean;
  is_active: boolean;
};

export type FormErrors<T> = Partial<Record<keyof T, string>>;

const int = (s: string) =>
  /^\d{1,4}$/.test(s.trim()) ? Number(s.trim()) : NaN;

export function parseServiceForm(
  input: ServiceFormInput,
  disciplines: string[],
):
  | { ok: true; row: ServiceRow }
  | { ok: false; errors: FormErrors<ServiceFormInput> } {
  const e: FormErrors<ServiceFormInput> = {};
  if (!disciplines.includes(input.disciplineId))
    e.disciplineId = "Escolhe a especialidade.";
  const name = input.name.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 100)
    e.name = "Entre 2 e 100 caracteres.";

  const duration = int(input.durationMin);
  if (!(duration >= 5 && duration <= 480))
    e.durationMin = "Entre 5 e 480 minutos.";
  else if (duration % 5) e.durationMin = "Em múltiplos de 5 minutos.";
  const buffer = input.bufferMin.trim() === "" ? 0 : int(input.bufferMin);
  if (!(buffer >= 0 && buffer <= 120)) e.bufferMin = "Entre 0 e 120 minutos.";

  const price = input.price.trim() === "" ? 0 : parseEurosToCents(input.price);
  if (price === null || price > 100_000_00)
    e.price = "Valor inválido (ex.: 35 ou 35,50).";

  const parallel = int(input.maxParallel);
  if (!(parallel >= 1 && parallel <= 10)) e.maxParallel = "Entre 1 e 10.";

  const code = (input.insuranceCode ?? "").trim().replace(/\s+/g, " ");
  if (code.length > 20) e.insuranceCode = "Até 20 caracteres.";

  if (!(input.onlineBooking in ONLINE_BOOKING))
    e.onlineBooking = "Escolhe uma opção.";

  if (Object.keys(e).length) return { ok: false, errors: e };
  return {
    ok: true,
    row: {
      discipline_id: input.disciplineId,
      name,
      duration_min: duration,
      buffer_min: buffer,
      price_cents: price!,
      max_parallel: parallel,
      insurance_code: code || null,
      online_booking: input.onlineBooking as OnlineBooking,
      requires_confirmation: input.requiresConfirmation,
      is_active: input.isActive,
    },
  };
}

export type RoomFormInput = {
  name: string;
  type: string;
  capacity: string;
  autoAssign: boolean;
  isActive: boolean;
  sort: string;
};

export type RoomRow = {
  name: string;
  type: ResourceType;
  capacity: number;
  auto_assign: boolean;
  is_active: boolean;
  sort: number;
};

export function parseRoomForm(
  input: RoomFormInput,
): { ok: true; row: RoomRow } | { ok: false; message: string } {
  const name = input.name.trim().replace(/\s+/g, " ");
  if (name.length < 1 || name.length > 60)
    return {
      ok: false,
      message: "Escreve o nome da sala (até 60 caracteres).",
    };
  if (!(input.type in RESOURCE_TYPES))
    return { ok: false, message: "Escolhe o tipo de sala." };
  const capacity = int(input.capacity);
  if (!(capacity >= 1 && capacity <= 50))
    return { ok: false, message: `${name}: capacidade entre 1 e 50 pessoas.` };
  const sort = input.sort.trim() === "" ? 0 : int(input.sort);
  if (!(sort >= 0 && sort <= 999))
    return { ok: false, message: `${name}: ordem entre 0 e 999.` };
  return {
    ok: true,
    row: {
      name,
      type: input.type as ResourceType,
      capacity,
      auto_assign: input.autoAssign,
      is_active: input.isActive,
      sort,
    },
  };
}

export function parseClosure(
  day: string,
  reason: string,
): { ok: true; day: string; reason: string } | { ok: false; message: string } {
  if (!isDateKey(day)) return { ok: false, message: "Escolhe o dia." };
  const r = reason.trim().replace(/\s+/g, " ");
  if (r.length < 2 || r.length > 120)
    return {
      ok: false,
      message: "Escreve o motivo (ex.: Natal, feriado municipal).",
    };
  return { ok: true, day, reason: r };
}

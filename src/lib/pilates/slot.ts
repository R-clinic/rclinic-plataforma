import type { TemplateInput } from "./forms";
import type { PilatesAgendaMode } from "./agenda";
import { weekdayName } from "./labels";
import {
  fromLocal,
  isDateKey,
  isoWeekday,
  minutesToTime,
} from "@/lib/time/lisbon";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Minuto do dia onde se carregou na grelha, arredondado aos 15 min de baixo. */
export function slotMinute(
  offsetPx: number,
  startMin: number,
  endMin: number,
  pxPerMin: number,
  step = 15,
): number {
  const raw = startMin + Math.max(0, offsetPx) / pxPerMin;
  const m = Math.floor(raw / step) * step;
  return Math.min(Math.max(m, startMin), endMin - step);
}

/**
 * Para onde vão as opções do menu da hora livre: «Criar turma aqui» e «Aula só
 * neste dia», já com o dia, a hora e, na vista do dia, o instrutor ou o estúdio
 * da coluna.
 */
export function slotLinks(opts: {
  day: string;
  minute: number;
  mode: PilatesAgendaMode;
  columnKey: string;
}) {
  const q = new URLSearchParams({
    dia: opts.day,
    hora: minutesToTime(opts.minute),
  });
  if (opts.mode === "staff" && UUID.test(opts.columnKey))
    q.set("instrutor", opts.columnKey);
  if (opts.mode === "room" && UUID.test(opts.columnKey))
    q.set("sala", opts.columnKey);
  return {
    template: `/aulas/turmas?nova=1&${q.toString()}`,
    single: `/aulas/nova?${q.toString()}`,
  };
}

export type SlotPreset = {
  day: string | null;
  time: string | null;
  staffId: string | null;
  roomId: string | null;
};

type SP = Record<string, string | string[] | undefined>;
const one = (v: SP[string]) => (typeof v === "string" ? v : null);

/** Lê o dia, a hora, o instrutor e o estúdio do endereço (o que for inválido fica vazio). */
export function readSlotPreset(sp: SP): SlotPreset {
  const day = one(sp.dia);
  const time = one(sp.hora);
  const staff = one(sp.instrutor);
  const room = one(sp.sala);
  return {
    day: day && isDateKey(day) ? day : null,
    time: time && TIME.test(time) ? time : null,
    staffId: staff && UUID.test(staff) ? staff : null,
    roomId: room && UUID.test(room) ? room : null,
  };
}

type Options = {
  services: { id: string; durationMin: number; staff: { id: string }[] }[];
  rooms: { id: string; capacity: number }[];
};

/** Escolhe serviço/instrutor/estúdio a partir do que veio da agenda. */
function pick(preset: SlotPreset, options: Options) {
  const service =
    (preset.staffId &&
      options.services.find((s) =>
        s.staff.some((x) => x.id === preset.staffId),
      )) ||
    options.services[0];
  const staffId =
    preset.staffId && service?.staff.some((x) => x.id === preset.staffId)
      ? preset.staffId
      : (service?.staff[0]?.id ?? "");
  const room =
    options.rooms.find((r) => r.id === preset.roomId) ??
    (options.rooms.length === 1 ? options.rooms[0] : undefined);
  return { service, staffId, room };
}

/** Turma nova já preenchida com o que se escolheu na agenda. */
export function templateFromSlot(
  blank: TemplateInput,
  preset: SlotPreset,
  options: Options,
  today: string,
): TemplateInput {
  const { service, staffId, room } = pick(preset, options);
  const weekday = preset.day ? isoWeekday(preset.day) : Number(blank.weekday);
  const time = preset.time ?? blank.startTime;
  const hour = time.endsWith(":00")
    ? `${Number(time.slice(0, 2))}h`
    : time.replace(":", "h");
  return {
    ...blank,
    name: `Pilates ${weekdayName(weekday).toLowerCase()} ${hour}`,
    serviceId: service?.id ?? blank.serviceId,
    staffId,
    resourceId: room?.id ?? blank.resourceId,
    capacity: room ? String(room.capacity) : blank.capacity,
    durationMin: String(service?.durationMin ?? blank.durationMin),
    weekday: String(weekday),
    startTime: time,
    startsOn: preset.day && preset.day > today ? preset.day : today,
  };
}

export type SingleSessionInput = {
  serviceId: string;
  staffId: string;
  resourceId: string;
  day: string;
  time: string;
  durationMin: string;
  capacity: string;
};

/** Aula só num dia, já preenchida com o que se escolheu na agenda. */
export function singleFromSlot(
  preset: SlotPreset,
  options: Options,
  today: string,
): SingleSessionInput {
  const { service, staffId, room } = pick(preset, options);
  return {
    serviceId: service?.id ?? "",
    staffId,
    resourceId: room?.id ?? "",
    day: preset.day ?? today,
    time: preset.time ?? "18:00",
    durationMin: String(service?.durationMin ?? 50),
    capacity: room ? String(room.capacity) : "",
  };
}

const int = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : NaN);

export function parseSingleSession(
  v: SingleSessionInput,
  now = new Date(),
):
  | {
      ok: true;
      args: {
        p_service: string;
        p_staff: string;
        p_resource: string;
        p_starts: string;
        p_duration: number;
        p_capacity: number;
      };
    }
  | { ok: false; message: string } {
  if (!UUID.test(v.serviceId))
    return { ok: false, message: "Escolhe o serviço." };
  if (!UUID.test(v.staffId))
    return { ok: false, message: "Escolhe o instrutor." };
  if (!UUID.test(v.resourceId))
    return { ok: false, message: "Escolhe o estúdio." };
  if (!isDateKey(v.day)) return { ok: false, message: "Escolhe o dia." };
  if (!TIME.test(v.time)) return { ok: false, message: "Hora inválida." };
  const duration = int(v.durationMin);
  if (!(duration >= 15 && duration <= 240))
    return { ok: false, message: "Duração entre 15 e 240 minutos." };
  const capacity = int(v.capacity);
  if (!(capacity >= 1 && capacity <= 50))
    return { ok: false, message: "Lotação entre 1 e 50." };
  const starts = fromLocal(v.day, v.time);
  if (starts.getTime() <= now.getTime())
    return { ok: false, message: "Escolhe uma hora que ainda não passou." };
  return {
    ok: true,
    args: {
      p_service: v.serviceId,
      p_staff: v.staffId,
      p_resource: v.resourceId,
      p_starts: starts.toISOString(),
      p_duration: duration,
      p_capacity: capacity,
    },
  };
}

/**
 * Agenda própria do Pilates (só aulas): arruma as aulas em colunas — dias (semana) ou,
 * num só dia, instrutores ou salas — e calcula as horas a mostrar. Sem BD, testável.
 */
import { assignLanes } from "@/lib/agenda/layout";
import { dateKeyOf, localMinutes } from "@/lib/time/lisbon";

export type AgendaClass = {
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
  color: string;
};

export type PlacedClass = AgendaClass & {
  startMin: number;
  endMin: number;
  lane: number;
  lanes: number;
};

export type AgendaColumn = { key: string; label: string; items: PlacedClass[] };

export type PilatesAgendaMode = "week" | "staff" | "room";

/** Horas visíveis: 8:00–20:00 por omissão, alargadas à hora certa pelas aulas. */
export function classHours(items: { startMin: number; endMin: number }[]) {
  let start = 8 * 60;
  let end = 20 * 60;
  for (const i of items) {
    start = Math.min(start, Math.floor(i.startMin / 60) * 60);
    end = Math.max(end, Math.ceil(i.endMin / 60) * 60);
  }
  return { startMin: start, endMin: Math.min(end, 24 * 60) };
}

function place(items: AgendaClass[]): PlacedClass[] {
  const withMin = items.map((c) => {
    const startMin = localMinutes(new Date(c.startsAt));
    const end = localMinutes(new Date(c.endsAt));
    return { ...c, startMin, endMin: end > startMin ? end : 24 * 60 };
  });
  const lanes = new Map(
    assignLanes(
      withMin.map((c) => ({ id: c.id, start: c.startMin, end: c.endMin })),
    ).map((p) => [p.id, p]),
  );
  return withMin.map((c) => ({
    ...c,
    lane: lanes.get(c.id)?.lane ?? 0,
    lanes: lanes.get(c.id)?.lanes ?? 1,
  }));
}

/**
 * Semana: uma coluna por dia. Dia: uma coluna por instrutor ou por sala (só os que
 * têm aulas nesse dia; as aulas canceladas também aparecem, a cinzento).
 */
export function buildColumns(
  classes: AgendaClass[],
  opts: {
    mode: PilatesAgendaMode;
    days: string[];
    dayLabel?: (d: string) => string;
  },
): AgendaColumn[] {
  if (opts.mode === "week")
    return opts.days.map((d) => ({
      key: d,
      label: opts.dayLabel?.(d) ?? d,
      items: place(
        classes.filter((c) => dateKeyOf(new Date(c.startsAt)) === d),
      ),
    }));
  const day = opts.days[0];
  const ofDay = classes.filter((c) => dateKeyOf(new Date(c.startsAt)) === day);
  const groups = new Map<string, { label: string; items: AgendaClass[] }>();
  for (const c of ofDay) {
    const key = opts.mode === "staff" ? c.staffId : (c.resourceId ?? "-");
    const label = opts.mode === "staff" ? c.instructor : c.room || "Sem sala";
    const g = groups.get(key) ?? { label, items: [] };
    g.items.push(c);
    groups.set(key, g);
  }
  return [...groups.entries()]
    .sort((a, b) => a[1].label.localeCompare(b[1].label, "pt"))
    .map(([key, g]) => ({ key, label: g.label, items: place(g.items) }));
}

/** "6/8", "8/8 cheia" ou "Cancelada". */
export function occupancyLabel(
  c: Pick<AgendaClass, "booked" | "capacity" | "cancelled">,
) {
  if (c.cancelled) return "Cancelada";
  return `${c.booked}/${c.capacity}${c.booked >= c.capacity ? " cheia" : ""}`;
}

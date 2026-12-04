/**
 * Lista de espera das consultas: regras puras (sem BD), usadas na página da lista,
 * na agenda (quem chamar para uma vaga) e nos testes.
 *
 * Regras do Rodrigo: 4 urgências com prazo em dias (editáveis em Definições);
 * "Pouco urgente" sem prazo por omissão. A agenda sugere quem chamar, a receção
 * marca, e a entrada fecha sozinha com a marcação.
 */
import { addDays, dateKeyOf, isDateKey } from "@/lib/time/lisbon";

export const URGENCIES = ["very_urgent", "urgent", "normal", "low"] as const;
export type WaitlistUrgency = (typeof URGENCIES)[number];

export const URGENCY_LABELS: Record<WaitlistUrgency, string> = {
  very_urgent: "Muito urgente",
  urgent: "Urgente",
  normal: "Normal",
  low: "Pouco urgente",
};

/** Cores das etiquetas (texto escuro sobre fundo claro, para se ler bem). */
export const URGENCY_STYLE: Record<WaitlistUrgency, string> = {
  very_urgent: "bg-[#fdecec] text-[#8a1c1c]",
  urgent: "bg-[#fdf0e1] text-[#7a4206]",
  normal: "bg-[#eef3f8] text-[#083050]",
  low: "bg-[#f1f1ee] text-[#4a5b6b]",
};

/** Dias até ao prazo, por urgência (null = sem prazo). */
export type WaitlistDeadlines = Record<WaitlistUrgency, number | null>;

export const DEFAULT_DEADLINES: WaitlistDeadlines = {
  very_urgent: 2,
  urgent: 7,
  normal: 21,
  low: null,
};

export type WaitlistEntry = {
  id: string;
  clientId: string;
  clientName: string;
  clientPhone: string | null;
  disciplineId: string;
  disciplineName: string;
  serviceId: string | null;
  serviceName: string | null;
  /** Profissionais preferidos; vazio = qualquer um. */
  staffIds: string[];
  urgency: WaitlistUrgency;
  note: string | null;
  /** "Lembrar-me em" (data sem hora). */
  remindOn: string | null;
  createdAt: string;
};

export type EntryState = {
  /** Prazo (data) ou null se não houver. */
  deadline: string | null;
  /** Dias que faltam até ao prazo (negativo = já passou). */
  daysLeft: number | null;
  /** Dias à espera. */
  waited: number;
  overdue: boolean;
  /** "Lembrar-me em" chegou. */
  remindDue: boolean;
  /** Precisa de atenção hoje (prazo passado, é hoje, ou lembrete). */
  attention: boolean;
};

function daysBetween(fromKey: string, toKey: string): number {
  const a = Date.UTC(
    +fromKey.slice(0, 4),
    +fromKey.slice(5, 7) - 1,
    +fromKey.slice(8, 10),
  );
  const b = Date.UTC(
    +toKey.slice(0, 4),
    +toKey.slice(5, 7) - 1,
    +toKey.slice(8, 10),
  );
  return Math.round((b - a) / 86_400_000);
}

export function entryState(
  e: Pick<WaitlistEntry, "urgency" | "createdAt" | "remindOn">,
  deadlines: WaitlistDeadlines,
  todayKey: string,
): EntryState {
  const created = dateKeyOf(new Date(e.createdAt));
  const days = deadlines[e.urgency];
  const deadline = days == null ? null : addDays(created, days);
  const daysLeft = deadline ? daysBetween(todayKey, deadline) : null;
  const overdue = daysLeft != null && daysLeft < 0;
  const remindDue = Boolean(e.remindOn && e.remindOn <= todayKey);
  return {
    deadline,
    daysLeft,
    waited: Math.max(0, daysBetween(created, todayKey)),
    overdue,
    remindDue,
    attention: overdue || daysLeft === 0 || remindDue,
  };
}

/** Texto curto do prazo ("Prazo passou há 2 dias", "Prazo hoje", "Faltam 3 dias"). */
export function deadlineText(s: EntryState): string {
  if (s.daysLeft == null) return "Sem prazo";
  if (s.daysLeft < 0)
    return `Prazo passou há ${-s.daysLeft} ${-s.daysLeft === 1 ? "dia" : "dias"}`;
  if (s.daysLeft === 0) return "Prazo hoje";
  return `Faltam ${s.daysLeft} ${s.daysLeft === 1 ? "dia" : "dias"}`;
}

/**
 * Ordem da lista: primeiro o que precisa de atenção, depois a urgência, depois quem
 * tem o prazo mais perto, e por fim quem está à espera há mais tempo.
 */
export function sortEntries<T extends WaitlistEntry>(
  entries: T[],
  deadlines: WaitlistDeadlines,
  todayKey: string,
): T[] {
  const rank = (u: WaitlistUrgency) => URGENCIES.indexOf(u);
  const st = new Map(
    entries.map((e) => [e.id, entryState(e, deadlines, todayKey)]),
  );
  return [...entries].sort((a, b) => {
    const sa = st.get(a.id)!;
    const sb = st.get(b.id)!;
    if (sa.attention !== sb.attention) return sa.attention ? -1 : 1;
    if (a.urgency !== b.urgency) return rank(a.urgency) - rank(b.urgency);
    const da = sa.daysLeft ?? Infinity;
    const db = sb.daysLeft ?? Infinity;
    if (da !== db) return da - db;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

type CatalogLike = {
  services: { id: string; disciplineId: string | null }[];
  staffServices: Record<string, string[]>;
};

/** O profissional pode atender este pedido (serviço pedido, ou algum da especialidade)? */
export function staffFits(
  e: Pick<WaitlistEntry, "staffIds" | "serviceId" | "disciplineId">,
  staffId: string,
  catalog: CatalogLike,
): boolean {
  if (e.staffIds.length && !e.staffIds.includes(staffId)) return false;
  const offers = catalog.staffServices[staffId] ?? [];
  if (e.serviceId) return offers.includes(e.serviceId);
  return catalog.services.some(
    (s) => s.disciplineId === e.disciplineId && offers.includes(s.id),
  );
}

/** Serviço a escolher ao marcar a partir da lista (o pedido, ou o 1.º da especialidade). */
export function serviceFor(
  e: Pick<WaitlistEntry, "serviceId" | "disciplineId">,
  staffId: string | undefined,
  catalog: CatalogLike,
): string {
  if (e.serviceId) return e.serviceId;
  const offers = staffId ? (catalog.staffServices[staffId] ?? []) : null;
  return (
    catalog.services.find(
      (s) =>
        s.disciplineId === e.disciplineId && (!offers || offers.includes(s.id)),
    )?.id ?? ""
  );
}

/**
 * Quem chamar para uma vaga: entradas abertas que este profissional pode atender
 * (sem profissional escolhido, todas), pela ordem da lista. Quem já tem marcação
 * nesse dia não aparece.
 */
export function slotCandidates<T extends WaitlistEntry>(
  entries: T[],
  slot: { staffId?: string; dateKey: string; busyClientIds?: Set<string> },
  catalog: CatalogLike,
  deadlines: WaitlistDeadlines,
  todayKey: string,
): T[] {
  return sortEntries(
    entries.filter(
      (e) =>
        (!slot.staffId || staffFits(e, slot.staffId, catalog)) &&
        !slot.busyClientIds?.has(e.clientId),
    ),
    deadlines,
    todayKey,
  );
}

// ---------------------------------------------------------------------------
// Formulários
// ---------------------------------------------------------------------------
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type WaitlistInput = {
  clientId: string;
  disciplineId: string | null;
  serviceId: string | null;
  staffIds: string[];
  urgency: WaitlistUrgency;
  note: string | null;
  remindOn: string | null;
};

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export function parseWaitlistInput(
  raw: Record<string, unknown>,
  { requireClient = true } = {},
): { ok: true; value: WaitlistInput } | { ok: false; message: string } {
  const clientId = str(raw.clientId);
  if (requireClient && !UUID.test(clientId))
    return { ok: false, message: "Escolhe o cliente." };
  const disciplineId = str(raw.disciplineId) || null;
  const serviceId = str(raw.serviceId) || null;
  if (serviceId && !UUID.test(serviceId))
    return { ok: false, message: "Serviço inválido." };
  if (!disciplineId && !serviceId)
    return { ok: false, message: "Escolhe a especialidade ou o serviço." };
  const staffRaw = Array.isArray(raw.staffIds) ? raw.staffIds : [];
  const staffIds = [...new Set(staffRaw.map(str).filter(Boolean))];
  if (staffIds.length > 20 || staffIds.some((s) => !UUID.test(s)))
    return { ok: false, message: "Profissionais inválidos." };
  const urgency = str(raw.urgency) as WaitlistUrgency;
  if (!URGENCIES.includes(urgency))
    return { ok: false, message: "Escolhe a urgência." };
  const note = str(raw.note) || null;
  if (note && note.length > 500)
    return { ok: false, message: "A nota tem no máximo 500 caracteres." };
  const remindOn = str(raw.remindOn) || null;
  if (remindOn && !isDateKey(remindOn))
    return { ok: false, message: "Data de “lembrar-me em” inválida." };
  return {
    ok: true,
    value: {
      clientId,
      disciplineId,
      serviceId,
      staffIds,
      urgency,
      note,
      remindOn,
    },
  };
}

/** Prazos das Definições: inteiros de 1 a 365; "Pouco urgente" pode ficar vazio (sem prazo). */
export function parseDeadlines(
  raw: Record<string, unknown>,
): { ok: true; value: WaitlistDeadlines } | { ok: false; message: string } {
  const out = {} as WaitlistDeadlines;
  for (const u of URGENCIES) {
    const v = str(raw[u]);
    if (!v && u === "low") {
      out[u] = null;
      continue;
    }
    if (!/^\d+$/.test(v) || +v < 1 || +v > 365)
      return {
        ok: false,
        message: `${URGENCY_LABELS[u]}: escreve um número de dias entre 1 e 365${u === "low" ? " (ou deixa vazio para não ter prazo)" : ""}.`,
      };
    out[u] = +v;
  }
  return { ok: true, value: out };
}

import { isDateKey } from "@/lib/time/lisbon";
import { isFrequency, seriesDates, type Frequency } from "./series";

/**
 * Bloquear tempo na agenda (reunião, tempo pessoal…): tipos, nomes e regras do
 * formulário. A base de dados garante o resto (supabase/migrations/*_agenda_blocks.sql).
 */
export const BLOCK_KINDS = [
  "meeting",
  "personal",
  "lunch",
  "training",
  "other",
] as const;
export type BlockKind = (typeof BLOCK_KINDS)[number];

export const BLOCK_KIND_LABELS: Record<BlockKind, string> = {
  meeting: "Reunião",
  personal: "Tempo pessoal",
  lunch: "Almoço",
  training: "Formação",
  other: "Outro",
};

export function isBlockKind(v: unknown): v is BlockKind {
  return BLOCK_KINDS.includes(v as BlockKind);
}

export const BLOCK_NOTE_MAX = 200;

export type BlockInput = {
  staffId: string;
  dateKey: string;
  start: string;
  end: string;
  kind: BlockKind;
  note: string | null;
  /** Dias (o primeiro e as repetições), cada um com as mesmas horas. */
  dates: string[];
};

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Valida o formulário "Bloquear tempo" (repetir é opcional). */
export function parseBlockForm(raw: {
  staffId?: unknown;
  dateKey?: unknown;
  start?: unknown;
  end?: unknown;
  kind?: unknown;
  note?: unknown;
  repeat?: unknown;
  until?: unknown;
}): { ok: true; value: BlockInput } | { ok: false; message: string } {
  const staffId = String(raw.staffId ?? "");
  const dateKey = String(raw.dateKey ?? "");
  const start = String(raw.start ?? "");
  const end = String(raw.end ?? "");
  const note = String(raw.note ?? "").trim();
  if (!UUID.test(staffId))
    return { ok: false, message: "Escolhe o profissional." };
  if (!isDateKey(dateKey)) return { ok: false, message: "Escolhe o dia." };
  if (!TIME.test(start) || !TIME.test(end))
    return { ok: false, message: "Escolhe as horas de início e de fim." };
  if (end <= start)
    return { ok: false, message: "A hora de fim tem de ser depois do início." };
  if (!isBlockKind(raw.kind))
    return { ok: false, message: "Escolhe o tipo (reunião, tempo pessoal…)." };
  if (note.length > BLOCK_NOTE_MAX)
    return {
      ok: false,
      message: `A nota tem no máximo ${BLOCK_NOTE_MAX} caracteres.`,
    };

  let dates = [dateKey];
  if (raw.repeat && raw.repeat !== "none") {
    if (!isFrequency(raw.repeat))
      return { ok: false, message: "Escolhe como repetir." };
    const until = String(raw.until ?? "");
    if (!isDateKey(until) || until <= dateKey)
      return {
        ok: false,
        message: "Escolhe até quando repetir (depois do primeiro dia).",
      };
    dates = seriesDates(dateKey, raw.repeat as Frequency, until);
  }
  return {
    ok: true,
    value: {
      staffId,
      dateKey,
      start,
      end,
      kind: raw.kind,
      note: note || null,
      dates,
    },
  };
}

/** Texto do bloco na agenda: "Reunião" ou "Reunião — nota" (só quem pode ver a nota). */
export function blockLabel(kind: BlockKind, note?: string | null): string {
  const label = BLOCK_KIND_LABELS[kind];
  return note ? `${label} — ${note}` : label;
}

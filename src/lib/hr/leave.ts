import { isDateKey } from "@/lib/time/lisbon";

export type LeaveKind =
  | "vacation"
  | "sick"
  | "justified"
  | "unjustified"
  | "family"
  | "training"
  | "other";
export type LeaveStatus = "pending" | "approved" | "rejected" | "cancelled";

export const LEAVE_LABELS: Record<LeaveKind, string> = {
  vacation: "Férias",
  sick: "Baixa médica",
  justified: "Falta justificada",
  unjustified: "Falta injustificada",
  family: "Assistência à família",
  training: "Formação",
  other: "Outra ausência",
};

/** Letra e cor de cada tipo nos mapas (a letra garante que não se depende só da cor). */
export const LEAVE_SHORT: Record<LeaveKind, string> = {
  vacation: "F",
  sick: "B",
  justified: "J",
  unjustified: "I",
  family: "A",
  training: "T",
  other: "O",
};
export const LEAVE_COLORS: Record<LeaveKind, string> = {
  vacation: "#2f7d5b",
  sick: "#b5462f",
  justified: "#4b4fb8",
  unjustified: "#8a2a5c",
  family: "#a8551f",
  training: "#0f7b8a",
  other: "#5b6b1f",
};

export const LEAVE_STATUS_LABELS: Record<LeaveStatus, string> = {
  pending: "À espera de aprovação",
  approved: "Aprovado",
  rejected: "Recusado",
  cancelled: "Cancelado",
};

/** O que cada pessoa pode pedir para si (baixas e faltas regista quem gere). */
export const SELF_KINDS: LeaveKind[] = [
  "vacation",
  "training",
  "justified",
  "family",
  "other",
];

export type LeaveInput = {
  kind: string;
  from: string;
  to: string;
  note: string;
};

export function parseLeave(
  input: LeaveInput,
  allowed: LeaveKind[],
):
  | { ok: true; kind: LeaveKind; from: string; to: string; note: string | null }
  | { ok: false; message: string } {
  if (!allowed.includes(input.kind as LeaveKind))
    return { ok: false, message: "Escolhe o tipo de ausência." };
  if (!isDateKey(input.from) || !isDateKey(input.to))
    return { ok: false, message: "Escolhe as datas." };
  if (input.to < input.from)
    return {
      ok: false,
      message: "O último dia tem de ser depois do primeiro.",
    };
  const days =
    (Date.parse(`${input.to}T00:00:00Z`) -
      Date.parse(`${input.from}T00:00:00Z`)) /
    86400000;
  if (days > 366)
    return { ok: false, message: "No máximo um ano de cada vez." };
  const note = input.note.trim().replace(/\s+/g, " ");
  if (note.length > 300)
    return { ok: false, message: "A nota pode ter no máximo 300 caracteres." };
  return {
    ok: true,
    kind: input.kind as LeaveKind,
    from: input.from,
    to: input.to,
    note: note || null,
  };
}

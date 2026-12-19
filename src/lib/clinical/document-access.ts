import { DOCUMENT_KIND_DISCIPLINE } from "./types";

/** Documentos que se emitem a partir da janela da marcação. */
export type AppointmentDocument = "unfitness" | "session_request";

/** O que `appointment_document_access` devolve (sem abrir a ficha clínica). */
export type AppointmentDocumentAccess = {
  clinicalAccess: boolean;
  follows: boolean;
  /** Permissão `clinical.documents` (administrador e receção). */
  permission: boolean;
  appointmentDiscipline: string | null;
  myDisciplines: string[];
};

/**
 * Para onde leva o botão da marcação (decisão do Rodrigo, 2026-12-19):
 *  * `record`: quem acompanha o utente e é da especialidade → ficha clínica, com o
 *    plano e o diagnóstico já preenchidos;
 *  * `appointment`: administrador e receção (sempre) e outros profissionais com
 *    motivo (`needsReason`) → página da marcação, sem ver a ficha clínica;
 *  * `blocked`: não pode (o motivo explica porquê).
 * A BD confirma tudo ao emitir (`appointment_document_create`).
 */
export type DocumentRoute =
  | { route: "record"; discipline: string }
  | { route: "appointment"; needsReason: boolean }
  | { route: "blocked"; reason: DocumentBlock };

export type DocumentBlock = "not_allowed" | "not_physio";

export function documentRoute(
  kind: AppointmentDocument,
  a: AppointmentDocumentAccess,
): DocumentRoute {
  const only = DOCUMENT_KIND_DISCIPLINE[kind];
  if (a.follows && a.clinicalAccess) {
    if (only && a.myDisciplines.includes(only))
      return { route: "record", discipline: only };
    if (!only && a.myDisciplines.length)
      return {
        route: "record",
        discipline:
          a.appointmentDiscipline &&
          a.myDisciplines.includes(a.appointmentDiscipline)
            ? a.appointmentDiscipline
            : a.myDisciplines[0],
      };
  }
  if (only && a.appointmentDiscipline !== only)
    return { route: "blocked", reason: "not_physio" };
  if (a.follows && a.clinicalAccess)
    return { route: "appointment", needsReason: false };
  if (a.permission) return { route: "appointment", needsReason: false };
  if (a.clinicalAccess) return { route: "appointment", needsReason: true };
  return { route: "blocked", reason: "not_allowed" };
}

/** Explicação curta para a equipa (português de Portugal). */
export function documentBlockText(
  kind: AppointmentDocument,
  reason: DocumentBlock,
): string {
  if (reason === "not_physio")
    return "O pedido de sessões é só das marcações de Fisioterapia.";
  return kind === "unfitness"
    ? "O teu acesso não inclui emitir declarações de inaptidão."
    : "O teu acesso não inclui emitir pedidos de sessões.";
}

/** Lê o JSON de `appointment_document_access` (null = marcação inexistente). */
export function parseDocumentAccess(
  data: unknown,
): AppointmentDocumentAccess | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  return {
    clinicalAccess: d.clinical_access === true,
    follows: d.follows === true,
    permission: d.permission === true,
    appointmentDiscipline:
      typeof d.discipline_id === "string" ? d.discipline_id : null,
    myDisciplines: Array.isArray(d.my_disciplines)
      ? d.my_disciplines.filter((x): x is string => typeof x === "string")
      : [],
  };
}

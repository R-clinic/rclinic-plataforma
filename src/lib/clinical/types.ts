/** Ficha clínica: tipos e nomes em português (partilhados entre servidor e navegador). */

export type EntryKind =
  | "anamnesis"
  | "assessment"
  | "session"
  | "reassessment"
  | "note"
  | "discharge";

export const ENTRY_KIND_LABEL: Record<EntryKind, string> = {
  anamnesis: "Anamnese",
  assessment: "Avaliação",
  session: "Registo de sessão",
  reassessment: "Reavaliação",
  note: "Nota",
  discharge: "Alta",
};

/** Tipos que se escolhem no formulário (a alta faz-se no acompanhamento). */
export const WRITABLE_KINDS: EntryKind[] = [
  "session",
  "anamnesis",
  "assessment",
  "reassessment",
  "note",
];

/** Tipos que usam modelo de perguntas. */
export const TEMPLATE_KINDS: EntryKind[] = [
  "anamnesis",
  "assessment",
  "reassessment",
];

export type AlertKind = "allergy" | "contraindication" | "other";
export const ALERT_KIND_LABEL: Record<AlertKind, string> = {
  allergy: "Alergia",
  contraindication: "Contraindicação",
  other: "Alerta",
};

export type FieldType = "text" | "textarea" | "yesno" | "choice" | "multi";
export const FIELD_TYPE_LABEL: Record<FieldType, string> = {
  text: "Texto curto",
  textarea: "Texto longo",
  yesno: "Sim / Não",
  choice: "Escolha uma opção",
  multi: "Escolha várias opções",
};

export type TemplateField = {
  id: string;
  label: string;
  type: FieldType;
  options?: string[];
};

export type Template = {
  id: string;
  disciplineId: string;
  kind: EntryKind;
  name: string;
  fields: TemplateField[];
  isActive: boolean;
  /** O utente preenche-o no portal antes da consulta. */
  forPortal: boolean;
};

export type DocumentKind = "report" | "unfitness";
export const DOCUMENT_KIND_LABEL: Record<DocumentKind, string> = {
  report: "Relatório clínico",
  unfitness: "Declaração de inaptidão temporária",
};

export type ConsentRelation = "self" | "guardian" | "representative";
export const CONSENT_RELATION_LABEL: Record<ConsentRelation, string> = {
  self: "O próprio",
  guardian: "Encarregado de educação / tutor",
  representative: "Representante legal",
};

export type ClinicalAttachment = {
  id: string;
  episode_id: string | null;
  discipline_id: string;
  title: string;
  filename: string;
  mime: string;
  size_bytes: number;
  author: string;
  created_at: string;
};

export type ClinicalDocument = {
  id: string;
  episode_id: string | null;
  discipline_id: string;
  kind: DocumentKind;
  title: string;
  period_from: string | null;
  period_to: string | null;
  author: string;
  created_at: string;
};

export type ClinicalQuestionnaire = {
  id: string;
  discipline_id: string;
  template_name: string;
  fields: TemplateField[];
  answers: Record<string, Answer>;
  submitted_at: string;
  appointment_id: string;
  appointment_at: string;
  reviewed_at: string | null;
  reviewer: string | null;
};

export type ConsentSummary = {
  id: string;
  title: string;
  version: number;
  signer_name: string;
  signer_relation: ConsentRelation;
  signed_at: string;
  revoked_at: string | null;
};

export type ClinicalExtras = {
  attachments: ClinicalAttachment[];
  documents: ClinicalDocument[];
  questionnaires: ClinicalQuestionnaire[];
  consents: ConsentSummary[];
};

export type Answer = string | string[] | boolean;

export type BodyPoint = {
  view: "front" | "back";
  /** Percentagem da largura/altura da figura (0–100). */
  x: number;
  y: number;
  label: string;
};

export type ClinicalEntry = {
  id: string;
  episode_id: string | null;
  discipline_id: string;
  kind: EntryKind;
  appointment_id: string | null;
  appointment_at: string | null;
  template_name: string | null;
  data: { fields?: TemplateField[]; answers?: Record<string, Answer> };
  body: string | null;
  pain_vas: number | null;
  body_map: BodyPoint[];
  author: string;
  author_id: string;
  created_at: string;
  updated_at: string;
  editable: boolean;
  addenda: { id: string; body: string; created_at: string; author: string }[];
};

export type ClinicalEpisode = {
  id: string;
  discipline_id: string;
  discipline: string;
  title: string;
  opened_on: string;
  closed_on: string | null;
  close_note: string | null;
  author: string;
  restricted: boolean;
  team: { id: string; name: string }[];
  authorized: { id: string; name: string }[] | null;
};

export type ClinicalAlert = {
  id: string;
  kind: AlertKind;
  text: string;
  created_at: string;
  author: string;
};

export type ClinicalRecord = {
  can_write: boolean;
  alerts: ClinicalAlert[];
  episodes: ClinicalEpisode[];
  entries: ClinicalEntry[];
};

export type ClinicalAccess = {
  allowed: boolean;
  follows: boolean;
  grant_until: string | null;
  my_disciplines: string[];
};

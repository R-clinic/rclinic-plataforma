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
  assessment: "Avaliação inicial",
  session: "Registo de sessão",
  reassessment: "Reavaliação",
  note: "Nota",
  discharge: "Alta",
};

/** Tipos que se escolhem no formulário (a alta faz-se no acompanhamento). */
export const WRITABLE_KINDS: EntryKind[] = [
  "session",
  "assessment",
  "reassessment",
  "anamnesis",
  "note",
];

/** Nome dos modelos por tipo (no editor de modelos). */
export const TEMPLATE_KIND_LABEL: Record<
  "anamnesis" | "assessment" | "reassessment",
  string
> = {
  anamnesis: "Anamnese",
  assessment: "Exame (avaliação inicial)",
  reassessment: "Reavaliação",
};

/** Tipos com diagnóstico, objetivos, plano e prognóstico. */
export const SECTION_KINDS: EntryKind[] = ["assessment", "reassessment"];

export type Prognosis = "favorable" | "guarded" | "unfavorable";
export const PROGNOSIS_LABEL: Record<Prognosis, string> = {
  favorable: "Favorável",
  guarded: "Reservado",
  unfavorable: "Desfavorável",
};

/** Diagnóstico, objetivos, plano de intervenção e prognóstico (texto livre). */
export type ClinicalSections = {
  diagnosis_primary?: string;
  diagnosis_secondary?: string;
  goals_short?: string;
  goals_long?: string;
  plan?: string;
  plan_frequency?: string;
  plan_sessions?: number;
  prognosis?: Prognosis;
  prognosis_notes?: string;
};

/** Parte de anamnese dentro da avaliação inicial. */
export type AnamnesisPart = {
  template_name: string | null;
  fields: TemplateField[];
  answers: Record<string, Answer>;
};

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

export type FieldType =
  "text" | "textarea" | "number" | "yesno" | "choice" | "multi";
export const FIELD_TYPE_LABEL: Record<FieldType, string> = {
  text: "Texto curto",
  textarea: "Texto longo",
  number: "Número (aparece no gráfico de evolução)",
  yesno: "Sim / Não",
  choice: "Escolha uma opção",
  multi: "Escolha várias opções",
};

export type TemplateField = {
  id: string;
  label: string;
  type: FieldType;
  options?: string[];
  /** Unidade dos campos em número (ex.: graus, kg, pontos). */
  unit?: string;
  /** Anamnese: a resposta passa para a anamnese seguinte, para confirmar
   *  (ex.: antecedentes, medicação, profissão). */
  carry?: boolean;
  /** Pergunta em destaque (ex.: alterações viscerais): caixa dourada no formulário e na ficha. */
  highlight?: boolean;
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

export type DocumentKind = "report" | "unfitness" | "session_request";
export const DOCUMENT_KIND_LABEL: Record<DocumentKind, string> = {
  report: "Relatório clínico",
  unfitness: "Declaração de inaptidão temporária",
  session_request: "Pedido de sessões de fisioterapia",
};
/** Tipos de documento que só existem numa especialidade (garantido também na BD). */
export const DOCUMENT_KIND_DISCIPLINE: Partial<Record<DocumentKind, string>> = {
  session_request: "physio",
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

export type Answer = string | string[] | boolean | number;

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
  data: {
    fields?: TemplateField[];
    answers?: Record<string, Answer>;
    /** Só na avaliação inicial: a anamnese (o exame fica em fields/answers). */
    anamnesis?: AnamnesisPart;
    /** Avaliação inicial e reavaliação: diagnóstico, objetivos, plano, prognóstico. */
    clinical?: ClinicalSections;
  };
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
  close_reason: CloseReason | null;
  events: {
    kind: "closed" | "reopened";
    reason: CloseReason | null;
    note: string | null;
    at: string;
    by: string;
  }[];
  author: string;
  restricted: boolean;
  team: { id: string; name: string }[];
  authorized: { id: string; name: string }[] | null;
};

export type CloseReason = "discharge" | "self_discontinued" | "no_shows";
export const CLOSE_REASON_LABEL: Record<CloseReason, string> = {
  discharge: "Alta",
  self_discontinued: "Deixou de vir por vontade própria",
  no_shows: "Deixou de vir por faltas",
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

export type ExerciseItem = {
  id?: string;
  exercise_id: string | null;
  name: string;
  instructions: string | null;
  video_url: string | null;
  sets: number | null;
  reps: number | null;
  hold_seconds: number | null;
  frequency: string | null;
  notes: string | null;
};

export type ExercisePlan = {
  id: string;
  episode_id: string | null;
  discipline_id: string;
  title: string;
  notes: string | null;
  author: string;
  created_at: string;
  updated_at: string;
  ended_at: string | null;
  items: ExerciseItem[];
};

export type LibraryExercise = {
  id: string;
  name: string;
  instructions: string | null;
  videoUrl: string | null;
  disciplineId: string | null;
  isActive: boolean;
};

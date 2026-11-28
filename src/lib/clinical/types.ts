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

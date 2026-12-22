import type {
  AnamnesisPart,
  ClinicalSections,
  Answer,
  BodyPoint,
  EntryKind,
  FieldType,
  TemplateField,
} from "./types";
import { ENTRY_KIND_LABEL, FIELD_TYPE_LABEL } from "./types";

const MAX_BODY = 20000;

export type EntryInput = {
  kind: string;
  /** Avaliação inicial: anamnese ({template_name, fields, answers}). */
  anamnesis?: unknown;
  /** Avaliação inicial / reavaliação: diagnóstico, objetivos, plano, prognóstico. */
  clinical?: unknown;
  body: string;
  painVas: number | null;
  bodyMap: unknown;
  fields: unknown;
  answers: unknown;
  templateName: string | null;
};

export type CleanEntry = {
  kind: EntryKind;
  body: string;
  painVas: number | null;
  bodyMap: BodyPoint[];
  data: {
    fields: TemplateField[];
    answers: Record<string, Answer>;
    anamnesis?: AnamnesisPart;
    clinical?: ClinicalSections;
  };
  templateName: string | null;
};

function isKind(k: unknown): k is EntryKind {
  return typeof k === "string" && k in ENTRY_KIND_LABEL;
}

/** Pontos do mapa do corpo: só os válidos, no máximo 30, valores arredondados. */
export function cleanBodyMap(raw: unknown): BodyPoint[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (p): p is BodyPoint =>
        !!p &&
        typeof p === "object" &&
        (p.view === "front" || p.view === "back") &&
        Number.isFinite(p.x) &&
        Number.isFinite(p.y),
    )
    .slice(0, 30)
    .map((p) => ({
      view: p.view,
      x: Math.min(100, Math.max(0, Math.round(p.x * 10) / 10)),
      y: Math.min(100, Math.max(0, Math.round(p.y * 10) / 10)),
      label: String(p.label ?? "")
        .trim()
        .slice(0, 60),
    }));
}

/** Campos de um modelo (vindos do formulário ou da BD), validados. */
export function cleanFields(raw: unknown): TemplateField[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: TemplateField[] = [];
  for (const f of raw.slice(0, 60)) {
    if (!f || typeof f !== "object") continue;
    const id = String(f.id ?? "").trim();
    const label = String(f.label ?? "")
      .trim()
      .slice(0, 200);
    const type = f.type as FieldType;
    if (!/^[a-z0-9_]{1,40}$/.test(id) || seen.has(id) || !label) continue;
    if (!(type in FIELD_TYPE_LABEL)) continue;
    seen.add(id);
    const field: TemplateField = { id, label, type };
    if (type === "choice" || type === "multi") {
      const opts = Array.isArray(f.options)
        ? f.options
            .map((o: unknown) => String(o).trim().slice(0, 80))
            .filter(Boolean)
            .slice(0, 20)
        : [];
      if (!opts.length) continue;
      field.options = opts;
    }
    if (type === "number") {
      const unit = String(f.unit ?? "")
        .trim()
        .slice(0, 12);
      if (unit) field.unit = unit;
    }
    if (f.carry === true) field.carry = true;
    if (f.highlight === true) field.highlight = true;
    out.push(field);
  }
  return out;
}

/** Respostas: só para campos do modelo e no formato do tipo de campo. */
export function cleanAnswers(
  fields: TemplateField[],
  raw: unknown,
): Record<string, Answer> {
  const src =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const out: Record<string, Answer> = {};
  for (const f of fields) {
    const v = src[f.id];
    if (v === undefined || v === null || v === "") continue;
    if (f.type === "yesno") {
      if (typeof v === "boolean") out[f.id] = v;
    } else if (f.type === "number") {
      const n = parseNumber(v);
      if (n !== null) out[f.id] = n;
    } else if (f.type === "multi") {
      if (Array.isArray(v)) {
        const picked = v.map(String).filter((o) => f.options?.includes(o));
        if (picked.length) out[f.id] = picked;
      }
    } else if (f.type === "choice") {
      if (typeof v === "string" && f.options?.includes(v)) out[f.id] = v;
    } else if (typeof v === "string" && v.trim()) {
      out[f.id] = v.trim().slice(0, f.type === "text" ? 300 : 5000);
    }
  }
  return out;
}

export function parseEntry(
  input: EntryInput,
): { ok: true; value: CleanEntry } | { ok: false; message: string } {
  if (!isKind(input.kind) || input.kind === "discharge")
    return { ok: false, message: "Escolhe o tipo de registo." };
  const body = String(input.body ?? "").trim();
  if (body.length > MAX_BODY)
    return { ok: false, message: "O texto é demasiado longo." };
  let painVas: number | null = null;
  if (input.painVas !== null && input.painVas !== undefined) {
    const n = Number(input.painVas);
    if (!Number.isInteger(n) || n < 0 || n > 10)
      return { ok: false, message: "A escala EVA vai de 0 a 10." };
    painVas = n;
  }
  const fields = cleanFields(input.fields);
  const answers = cleanAnswers(fields, input.answers);
  const bodyMap = cleanBodyMap(input.bodyMap);
  const anamnesis =
    input.kind === "assessment"
      ? cleanAnamnesisPart(input.anamnesis)
      : undefined;
  const clinical =
    input.kind === "assessment" || input.kind === "reassessment"
      ? cleanSections(input.clinical)
      : undefined;
  if (
    !body &&
    !Object.keys(answers).length &&
    painVas === null &&
    !bodyMap.length &&
    !anamnesis &&
    !clinical
  )
    return { ok: false, message: "O registo está vazio." };
  return {
    ok: true,
    value: {
      kind: input.kind,
      body,
      painVas,
      bodyMap,
      data: {
        fields,
        answers,
        ...(anamnesis ? { anamnesis } : {}),
        ...(clinical ? { clinical } : {}),
      },
      templateName: input.templateName?.trim().slice(0, 80) || null,
    },
  };
}

/** Identificador de campo a partir do texto da pergunta ("Dor à noite?" → "dor_a_noite"). */
export function fieldId(label: string, taken: string[]): string {
  const base =
    label
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 30) || "campo";
  let id = base;
  for (let i = 2; taken.includes(id); i++) id = `${base}_${i}`;
  return id;
}

/** Texto de uma resposta para mostrar. */
/** "12,5" ou 12.5 → 12.5 (até 3 casas decimais; null se não for número). */
export function parseNumber(v: unknown): number | null {
  const n =
    typeof v === "number"
      ? v
      : typeof v === "string" && /^-?\d+([.,]\d+)?$/.test(v.trim())
        ? Number(v.trim().replace(",", "."))
        : NaN;
  if (!Number.isFinite(n) || Math.abs(n) > 1e6) return null;
  return Math.round(n * 1000) / 1000;
}

export function answerText(a: Answer | undefined, unit?: string): string {
  if (a === undefined) return "—";
  if (typeof a === "number")
    return `${a.toLocaleString("pt-PT")}${unit ? ` ${unit}` : ""}`;
  if (typeof a === "boolean") return a ? "Sim" : "Não";
  if (Array.isArray(a)) return a.join(", ");
  return a;
}

const PROGNOSES = ["favorable", "guarded", "unfavorable"] as const;

/** Diagnóstico, objetivos, plano e prognóstico: só os campos preenchidos. */
export function cleanSections(raw: unknown): ClinicalSections | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const t = (k: string, max: number) => {
    const v = String(r[k] ?? "").trim();
    return v ? v.slice(0, max) : undefined;
  };
  const out: ClinicalSections = {
    diagnosis_primary: t("diagnosis_primary", 300),
    diagnosis_secondary: t("diagnosis_secondary", 1000),
    goals_short: t("goals_short", 2000),
    goals_long: t("goals_long", 2000),
    plan: t("plan", 4000),
    plan_frequency: t("plan_frequency", 80),
    prognosis_notes: t("prognosis_notes", 1000),
  };
  const sessions = parseNumber(r.plan_sessions);
  if (
    sessions !== null &&
    Number.isInteger(sessions) &&
    sessions > 0 &&
    sessions <= 200
  )
    out.plan_sessions = sessions;
  if (PROGNOSES.includes(r.prognosis as (typeof PROGNOSES)[number]))
    out.prognosis = r.prognosis as ClinicalSections["prognosis"];
  const clean = Object.fromEntries(
    Object.entries(out).filter(([, v]) => v !== undefined),
  ) as ClinicalSections;
  return Object.keys(clean).length ? clean : undefined;
}

/** A parte de anamnese dentro da avaliação inicial. */
export function cleanAnamnesisPart(raw: unknown): AnamnesisPart | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const fields = cleanFields(r.fields);
  const answers = cleanAnswers(fields, r.answers);
  if (!Object.keys(answers).length) return undefined;
  return {
    template_name:
      String(r.template_name ?? "")
        .trim()
        .slice(0, 80) || null,
    fields,
    answers,
  };
}

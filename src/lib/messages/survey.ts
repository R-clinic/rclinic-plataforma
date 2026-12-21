/**
 * Inquérito de satisfação (melhoria n.º 5): link /inquerito/<código> sem entrar.
 * Perguntas editáveis (`survey_questions`, Definições → Inquérito de satisfação): a principal
 * «recomendaria a Rclinic? (0 a 10)» fica sempre; as outras são estrelas, sim/não ou texto.
 * Regras na BD: `survey_info` / `survey_answer`; resultados em `survey_results`
 * (por profissional só o administrador; abaixo de `SURVEY_MIN_STAFF` respostas avisa «poucas»).
 */
export const SURVEY_CODE = /^[0-9a-f]{16}$/;

export const SURVEY_QUESTION =
  "De 0 a 10, qual a probabilidade de recomendar a Rclinic a um amigo ou familiar?";

export type SurveyKind = "nps" | "stars" | "yesno" | "text";
export type SurveyValue = number | boolean | string;
export type SurveyQuestion = {
  id: string;
  kind: SurveyKind;
  label: string;
  core: boolean;
};

export const SURVEY_KINDS: { value: SurveyKind; label: string }[] = [
  { value: "stars", label: "Estrelas (1 a 5)" },
  { value: "nps", label: "Nota de 0 a 10" },
  { value: "yesno", label: "Sim / Não" },
  { value: "text", label: "Texto livre" },
];

/** Abaixo disto as médias de um profissional dizem pouco (aviso; igual à BD). */
export const SURVEY_MIN_STAFF = 5;

const KINDS = new Set<string>(["nps", "stars", "yesno", "text"]);

export function parseSurveyQuestions(v: unknown): SurveyQuestion[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((q) => {
    if (!q || typeof q !== "object") return [];
    const r = q as Record<string, unknown>;
    if (typeof r.id !== "string" || typeof r.label !== "string") return [];
    if (typeof r.kind !== "string" || !KINDS.has(r.kind)) return [];
    return [
      {
        id: r.id,
        kind: r.kind as SurveyKind,
        label: r.label,
        core: r.core === true,
      },
    ];
  });
}

/** Valor aceite para o tipo da pergunta (vazio/fora do tipo → undefined). */
export function surveyValue(
  kind: SurveyKind,
  v: unknown,
): SurveyValue | undefined {
  if (kind === "nps" || kind === "stars") {
    const [min, max] = kind === "nps" ? [0, 10] : [1, 5];
    return typeof v === "number" && Number.isInteger(v) && v >= min && v <= max
      ? v
      : undefined;
  }
  if (kind === "yesno") return typeof v === "boolean" ? v : undefined;
  if (typeof v !== "string") return undefined;
  const t = v.trim().slice(0, 1000);
  return t || undefined;
}

/** Respostas a enviar (só as válidas); null se faltar a pergunta principal. */
export function surveyPayload(
  questions: SurveyQuestion[],
  answers: Record<string, unknown>,
): Record<string, SurveyValue> | null {
  const out: Record<string, SurveyValue> = {};
  for (const q of questions) {
    const v = surveyValue(q.kind, answers[q.id]);
    if (v !== undefined) out[q.id] = v;
    else if (q.core) return null;
  }
  return out;
}

export type SurveyQuestionInput = {
  id: string | null;
  kind: SurveyKind;
  label: string;
  active: boolean;
  core: boolean;
};

/** Valida a lista editada nas Definições (texto 3–200, a principal fica ativa e 0–10). */
export function parseSurveyQuestionList(
  rows: SurveyQuestionInput[],
): { ok: true; rows: SurveyQuestionInput[] } | { ok: false; error: string } {
  if (rows.length > 30) return { ok: false, error: "No máximo 30 perguntas." };
  const out: SurveyQuestionInput[] = [];
  for (const r of rows) {
    const label = r.label.trim().replace(/\s+/g, " ");
    if (label.length < 3 || label.length > 200)
      return {
        ok: false,
        error: "Cada pergunta precisa de um texto entre 3 e 200 caracteres.",
      };
    if (!KINDS.has(r.kind))
      return { ok: false, error: "Tipo de pergunta inválido." };
    out.push(
      r.core ? { ...r, label, kind: "nps", active: true } : { ...r, label },
    );
  }
  if (out.filter((r) => r.core).length !== 1)
    return { ok: false, error: "A pergunta principal (0 a 10) tem de ficar." };
  return { ok: true, rows: out };
}

export type SurveyState = "open" | "answered" | "expired" | "invalid";

export function parseSurveyState(v: unknown): SurveyState {
  return v === "open" || v === "answered" || v === "expired" ? v : "invalid";
}

export function surveyResultText(state: SurveyState): string {
  switch (state) {
    case "answered":
      return "Obrigado pela sua resposta! Ajuda-nos a melhorar.";
    case "expired":
      return "Este inquérito já terminou. Obrigado na mesma!";
    case "open":
      return "";
    default:
      return "Este link não é válido.";
  }
}

export type ScoreCount = { score: number; n: number };

/**
 * Resumo das notas: média, n.º de respostas e o «índice de recomendação»
 * (% que dão 9–10 menos % que dão 0–6, de −100 a 100).
 */
export function surveySummary(scores: ScoreCount[]) {
  const total = scores.reduce((t, s) => t + s.n, 0);
  if (!total)
    return { total: 0, average: null, nps: null, promoters: 0, detractors: 0 };
  const sum = scores.reduce((t, s) => t + s.score * s.n, 0);
  const promoters = scores
    .filter((s) => s.score >= 9)
    .reduce((t, s) => t + s.n, 0);
  const detractors = scores
    .filter((s) => s.score <= 6)
    .reduce((t, s) => t + s.n, 0);
  return {
    total,
    average: Math.round((sum / total) * 10) / 10,
    nps: Math.round(((promoters - detractors) / total) * 100),
    promoters,
    detractors,
  };
}

/** Contagem por nota de 0 a 10 (as que não têm respostas ficam a 0). */
export function scoreBars(scores: ScoreCount[]): ScoreCount[] {
  const m = new Map(scores.map((s) => [s.score, s.n]));
  return Array.from({ length: 11 }, (_, score) => ({
    score,
    n: m.get(score) ?? 0,
  }));
}

export type QuestionStat = {
  q: string;
  kind: SurveyKind;
  label: string;
  n: number;
  avg: number | null;
};

/** Valor de uma pergunta nos resultados: «4,6 de 5», «92% sim», «8,4 de 10». */
export function questionStatText(kind: SurveyKind, avg: number | null): string {
  if (avg === null || avg === undefined) return "—";
  const n = Number(avg).toLocaleString("pt-PT");
  if (kind === "yesno") return `${n}% sim`;
  return `${n} de ${kind === "nps" ? 10 : 5}`;
}

/** Fração (0–1) para desenhar a barra de uma pergunta. */
export function questionStatShare(
  kind: SurveyKind,
  avg: number | null,
): number {
  if (avg === null || avg === undefined) return 0;
  const max = kind === "yesno" ? 100 : kind === "nps" ? 10 : 5;
  const min = kind === "stars" ? 1 : 0;
  return Math.max(0, Math.min(1, (Number(avg) - min) / (max - min)));
}

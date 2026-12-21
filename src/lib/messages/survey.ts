/**
 * Inquérito de satisfação (melhoria n.º 5): link /inquerito/<código> sem entrar.
 * Pergunta: recomendaria a Rclinic? (0 a 10) e um comentário opcional.
 * Regras na BD: `survey_info` / `survey_answer`; resultados em `survey_results`.
 */
export const SURVEY_CODE = /^[0-9a-f]{16}$/;

export const SURVEY_QUESTION =
  "De 0 a 10, qual a probabilidade de recomendar a Rclinic a um amigo ou familiar?";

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

/**
 * Juntar fichas duplicadas: nomes do que muda de ficha e erros em português.
 * As regras estão na BD (`client_merge`, `client_merge_preview`).
 */

export const MERGE_GROUPS = [
  ["appointments", "Marcações"],
  ["payments", "Pagamentos e faturas"],
  ["packs", "Packs"],
  ["pilates", "Pilates (lugares, aulas, mensalidades, reposições)"],
  ["waitlist", "Lista de espera das consultas"],
  ["messages", "Consentimentos e mensagens"],
  ["insurances", "Seguros e subsistemas"],
  ["clinical", "Registos da ficha clínica"],
] as const;

export type MergeGroup = (typeof MERGE_GROUPS)[number][0];
export type MergeCounts = Record<MergeGroup, number>;

const MERGE_ERRORS: Record<string, string> = {
  merge_same: "Escolhe duas fichas diferentes.",
  merge_already: "Uma das fichas já foi junta a outra.",
  merge_missing: "Não foi possível encontrar as duas fichas.",
  merge_two_accounts:
    "As duas fichas têm conta na área de cliente, por isso não se podem juntar aqui.",
  merge_pilates:
    "As duas fichas têm Pilates ao mesmo tempo (a mesma turma, aula, mensalidade ou lista de espera). Resolve primeiro no Pilates e depois junta.",
};

export function mergeErrorMessage(hint: string | null | undefined): string {
  return (hint && MERGE_ERRORS[hint]) ?? "Não foi possível juntar as fichas.";
}

/** Lê a resposta de `client_merge_preview` ({counts, conflict}). */
export function parseMergePreview(raw: unknown): {
  counts: MergeCounts;
  conflict: string | null;
} {
  const obj = (raw ?? {}) as {
    counts?: Record<string, unknown>;
    conflict?: unknown;
  };
  const counts = Object.fromEntries(
    MERGE_GROUPS.map(([k]) => {
      const n = Number(obj.counts?.[k] ?? 0);
      return [k, Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0];
    }),
  ) as MergeCounts;
  return {
    counts,
    conflict: typeof obj.conflict === "string" ? obj.conflict : null,
  };
}

/** "3 marcações" — linhas só do que existe. */
export function mergeSummary(c: MergeCounts): string[] {
  return MERGE_GROUPS.filter(([k]) => c[k] > 0).map(
    ([k, label]) => `${label}: ${c[k]}`,
  );
}

import type {
  ClinicalEntry,
  ClinicalSections,
  EntryKind,
  TemplateField,
} from "./types";

const byDate = (a: ClinicalEntry, b: ClinicalEntry) =>
  a.created_at.localeCompare(b.created_at);

function scope(
  entries: ClinicalEntry[],
  discipline: string,
  episodeId: string | null,
) {
  return entries.filter(
    (e) =>
      e.discipline_id === discipline &&
      // Sem acompanhamento: só registos soltos (nunca os de outro problema).
      (episodeId ? e.episode_id === episodeId : !e.episode_id),
  );
}

/**
 * Tipo de registo por omissão: "Avaliação inicial" enquanto não houver nenhuma
 * nessa especialidade (e acompanhamento, se escolhido); depois, registo de sessão.
 */
export function defaultEntryKind(
  entries: ClinicalEntry[],
  discipline: string,
  episodeId: string | null,
): EntryKind {
  return scope(entries, discipline, episodeId).some(
    (e) => e.kind === "assessment",
  )
    ? "session"
    : "assessment";
}

/** Diagnóstico, objetivos, plano e prognóstico mais recentes (para começar a reavaliação). */
export function currentSections(
  entries: ClinicalEntry[],
  discipline: string,
  episodeId: string | null,
): (ClinicalSections & { at: string; author: string }) | null {
  const last = scope(entries, discipline, episodeId)
    .filter((e) => e.data?.clinical)
    .sort(byDate)
    .at(-1);
  return last
    ? { ...last.data.clinical!, at: last.created_at, author: last.author }
    : null;
}

/** Mudanças do diagnóstico primário ao longo do tempo (sem repetir o mesmo texto). */
export function diagnosisHistory(
  entries: ClinicalEntry[],
  discipline: string,
  episodeId: string | null,
): { text: string; at: string; author: string }[] {
  const out: { text: string; at: string; author: string }[] = [];
  for (const e of scope(entries, discipline, episodeId).sort(byDate)) {
    const text = e.data?.clinical?.diagnosis_primary;
    if (text && text !== out.at(-1)?.text)
      out.push({ text, at: e.created_at, author: e.author });
  }
  return out;
}

/**
 * Respostas que passam da última anamnese (com o mesmo modelo) para a nova, só nas
 * perguntas marcadas "carry" (antecedentes, medicação…). Para o profissional confirmar.
 */
export function carriedAnswers(
  entries: ClinicalEntry[],
  discipline: string,
  templateName: string,
  fields: import("./types").TemplateField[],
): { answers: Record<string, import("./types").Answer>; from: string | null } {
  const carry = fields.filter((f) => f.carry).map((f) => f.id);
  if (!carry.length) return { answers: {}, from: null };
  const last = [...entries]
    .filter((e) => e.discipline_id === discipline)
    .map((e) => ({
      e,
      part:
        e.data?.anamnesis?.template_name === templateName
          ? e.data.anamnesis
          : e.kind === "anamnesis" && e.template_name === templateName
            ? { answers: e.data?.answers ?? {} }
            : null,
    }))
    .filter((x) => x.part)
    .sort((a, b) => a.e.created_at.localeCompare(b.e.created_at))
    .at(-1);
  if (!last) return { answers: {}, from: null };
  const answers = Object.fromEntries(
    carry
      .filter((id) => last.part!.answers[id] !== undefined)
      .map((id) => [id, last.part!.answers[id]]),
  );
  return {
    answers,
    from: Object.keys(answers).length ? last.e.created_at : null,
  };
}

/**
 * Junta as perguntas seguidas «em destaque» (ex.: alterações viscerais) num só grupo,
 * para o formulário as mostrar numa caixa própria; as outras ficam como estão.
 */
export function fieldGroups(
  fields: TemplateField[],
): { highlight: boolean; fields: TemplateField[] }[] {
  const out: { highlight: boolean; fields: TemplateField[] }[] = [];
  for (const f of fields) {
    const h = Boolean(f.highlight);
    const last = out[out.length - 1];
    if (last && last.highlight === h) last.fields.push(f);
    else out.push({ highlight: h, fields: [f] });
  }
  return out;
}

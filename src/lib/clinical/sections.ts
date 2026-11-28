import type { ClinicalEntry, ClinicalSections, EntryKind } from "./types";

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
      (episodeId ? e.episode_id === episodeId : true),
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

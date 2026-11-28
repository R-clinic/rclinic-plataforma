import type { ClinicalEntry, ClinicalEpisode } from "./types";

const d = (iso: string) =>
  `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/**
 * Rascunho de relatório clínico a partir de um acompanhamento (o profissional
 * revê e escreve o resto antes de emitir).
 */
export function reportDraft(
  episode: ClinicalEpisode | undefined,
  entries: ClinicalEntry[],
  disciplineName: string,
): string {
  const mine = episode
    ? entries.filter((e) => e.episode_id === episode.id)
    : entries;
  const sessions = mine.filter((e) => e.kind === "session").length;
  const vas = mine
    .filter((e) => e.pain_vas !== null)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const lines: string[] = [];
  if (episode) {
    lines.push(
      `Motivo do acompanhamento: ${episode.title}.`,
      `Acompanhamento em ${disciplineName} desde ${d(episode.opened_on)}${episode.closed_on ? `, com alta a ${d(episode.closed_on)}` : ""}.`,
    );
  }
  if (sessions) lines.push(`Sessões realizadas: ${sessions}.`);
  if (vas.length >= 2)
    lines.push(
      `Dor (escala EVA): ${vas[0].pain_vas}/10 no início e ${vas.at(-1)!.pain_vas}/10 no último registo.`,
    );
  else if (vas.length === 1)
    lines.push(`Dor (escala EVA): ${vas[0].pain_vas}/10.`);
  lines.push(
    "",
    "Avaliação e intervenção:",
    "[descrever]",
    "",
    "Evolução e recomendações:",
    "[descrever]",
  );
  return lines.join("\n");
}

/** Rascunho da declaração de inaptidão temporária (texto a validar — dúvida legal n.º 27). */
export function unfitnessDraft(input: {
  clientName: string;
  disciplineName: string;
  from: string;
  to: string;
  activity: string;
}): string {
  const activity = input.activity.trim() || "atividade física / desportiva";
  return [
    `Para os devidos efeitos, declara-se que ${input.clientName} se encontra em acompanhamento de ${input.disciplineName} na Rclinic.`,
    "",
    `Por motivos clínicos, recomenda-se a suspensão de ${activity} entre ${input.from ? d(input.from) : "[data]"} e ${input.to ? d(input.to) : "[data]"}.`,
  ].join("\n");
}

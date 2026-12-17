import { addDays, addMonths } from "@/lib/time/lisbon";
import { currentSections } from "./sections";
import {
  PROGNOSIS_LABEL,
  type ClinicalEntry,
  type ClinicalEpisode,
} from "./types";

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
  const discipline = episode?.discipline_id ?? mine[0]?.discipline_id ?? "";
  const s = currentSections(mine, discipline, episode?.id ?? null);
  if (s?.diagnosis_primary)
    lines.push("", `Diagnóstico: ${s.diagnosis_primary}.`);
  if (s?.diagnosis_secondary)
    lines.push(`Diagnósticos secundários: ${s.diagnosis_secondary}`);
  if (s?.goals_short || s?.goals_long) {
    lines.push("", "Objetivos:");
    if (s.goals_short) lines.push(`- curto prazo: ${s.goals_short}`);
    if (s.goals_long) lines.push(`- longo prazo: ${s.goals_long}`);
  }
  if (s?.plan) lines.push("", `Plano de intervenção: ${s.plan}`);
  if (s?.prognosis)
    lines.push(
      "",
      `Prognóstico: ${PROGNOSIS_LABEL[s.prognosis].toLowerCase()}${s.prognosis_notes ? ` (${s.prognosis_notes})` : ""}.`,
    );
  lines.push("", "Evolução e recomendações:", "[descrever]");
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

/** Durações rápidas da declaração de inaptidão (o último dia conta). */
export const UNFIT_DURATIONS = [
  { key: "1w", label: "1 semana" },
  { key: "2w", label: "2 semanas" },
  { key: "1m", label: "1 mês" },
  { key: "3m", label: "3 meses" },
] as const;
export type UnfitDuration = (typeof UNFIT_DURATIONS)[number]["key"];

/** Último dia da inaptidão a partir do 1.º dia (ex.: 1 semana desde 2.ª → domingo). */
export function unfitnessUntil(from: string, duration: UnfitDuration): string {
  switch (duration) {
    case "1w":
      return addDays(from, 6);
    case "2w":
      return addDays(from, 13);
    case "1m":
      return monthsLater(from, 1);
    case "3m":
      return monthsLater(from, 3);
  }
}

/** Véspera do mesmo dia n meses depois; se esse dia não existe (31 → fev.), o último dia do mês. */
function monthsLater(from: string, n: number): string {
  const same = addMonths(from, n);
  return same.slice(8) < from.slice(8) ? same : addDays(same, -1);
}

/** Códigos dos atos de fisioterapia que vão sempre no pedido de sessões (pedido do Rodrigo). */
export const SESSION_REQUEST_CODES = [
  { code: "2380", label: "Treino em Atividade de Vida Diária" },
  { code: "2340", label: "Fortalecimento Muscular de + 1 Membro ou Geral" },
  { code: "2345", label: "Mobilização Articular Passiva" },
  { code: "2338", label: "Cinesiterapia Vertebral" },
  { code: "2343", label: "Massagem Manual de mais de uma região" },
] as const;

export const SESSION_REQUEST_DEFAULT = 20;

/** Texto do pedido de sessões de fisioterapia, com os códigos. */
export function sessionRequestDraft(input: {
  clientName: string;
  /** Sexo da ficha: «da utente» / «do utente»; sem ele, «em nome de». */
  clientSex?: "female" | "male" | null;
  sessions: number;
  reason: string;
  /** Seguro/subsistema escolhido (opcional): vai numa linha no fim. */
  insurance?: { name: string; memberNumber: string | null } | null;
}): string {
  const reason = input.reason.trim() || "[motivo]";
  const who =
    input.clientSex === "female"
      ? `da utente ${input.clientName}`
      : input.clientSex === "male"
        ? `do utente ${input.clientName}`
        : `em nome de ${input.clientName}`;
  return [
    `Peço, atenciosamente, ${input.sessions} sessões de fisioterapia ${who}, por apresentar sintomatologia referente a ${reason}, sendo por isso necessária alguma intervenção fisioterapêutica, com os seguintes códigos:`,
    "",
    ...SESSION_REQUEST_CODES.map((c) => `${c.code} - ${c.label}`),
    ...(input.insurance
      ? [
          "",
          `Entidade: ${input.insurance.name}${
            input.insurance.memberNumber
              ? ` (n.º de beneficiário ${input.insurance.memberNumber})`
              : ""
          }.`,
        ]
      : []),
  ].join("\n");
}

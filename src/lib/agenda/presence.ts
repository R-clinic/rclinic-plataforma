import { formatDate, formatHour } from "@/lib/time/format";
import { dateKeyOf, formatTime, fromLocal } from "@/lib/time/lisbon";

/**
 * Declaração de presença: as horas vêm da marcação, mas a receção pode mudá-las
 * (pedido do Rodrigo: ex. o utente chegou antes ou ficou depois). O dia é sempre o
 * da marcação. Texto partilhado pelo ecrã e pelo PDF enviado por email.
 */

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

export type PresenceTimes = {
  from: Date;
  to: Date;
  /** As horas escolhidas não davam (fim antes do início…): voltou às da marcação. */
  invalid: boolean;
  /** Mudadas em relação à marcação. */
  edited: boolean;
};

/** Horas da declaração: «inicio»/«fim» (HH:MM, hora de Lisboa) no dia da marcação. */
export function presenceTimes(
  startsAt: Date,
  endsAt: Date,
  inicio: unknown,
  fim: unknown,
): PresenceTimes {
  const day = dateKeyOf(startsAt);
  const defFrom = formatTime(startsAt);
  const defTo = formatTime(endsAt);
  const a = typeof inicio === "string" && inicio ? inicio : defFrom;
  const b = typeof fim === "string" && fim ? fim : defTo;
  const base = { from: startsAt, to: endsAt, edited: false };
  if (!HHMM.test(a) || !HHMM.test(b)) return { ...base, invalid: true };
  if (a === defFrom && b === defTo) return { ...base, invalid: false };
  const from = fromLocal(day, a);
  const to = fromLocal(day, b);
  if (to <= from) return { ...base, invalid: true };
  return { from, to, invalid: false, edited: true };
}

/** Pedaço de texto; `bold` para os nomes, como no papel. */
export type Segment = { text: string; bold?: boolean };

export function presenceSegments(p: {
  client: string;
  companion: string;
  company: string;
  from: Date;
  to: Date;
  discipline: string | null;
}): Segment[] {
  const place = `nas instalações da ${p.company || "Rclinic"}`;
  const when = `no dia ${formatDate(p.from)}, entre as ${formatHour(p.from)} e as ${formatHour(p.to)}`;
  const what = p.discipline ? `, em consulta de ${p.discipline}` : "";
  const head: Segment = { text: "Para os devidos efeitos, declara-se que " };
  if (p.companion)
    return [
      head,
      { text: p.companion, bold: true },
      { text: ` esteve presente ${place} ${when}, como acompanhante de ` },
      { text: p.client, bold: true },
      { text: `${what}.` },
    ];
  return [
    head,
    { text: p.client, bold: true },
    { text: ` esteve presente ${place} ${when}${what}.` },
  ];
}

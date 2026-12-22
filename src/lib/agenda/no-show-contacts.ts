/**
 * Lista «Contactar» (pedido do Rodrigo, 2026-12-22): quem faltou ou desmarcou tarde
 * nos últimos 7 dias e ainda não foi contactado pela receção. As regras de quem entra
 * e sai estão na BD (`no_show_followups`); aqui ficam os textos e as contas pequenas.
 */
import { dateKeyOf, addDays } from "@/lib/time/lisbon";
import { formatDateKey, formatHour } from "@/lib/time/format";

export const CONTACT_OUTCOMES = [
  "called",
  "messaged",
  "rebooked",
  "no_answer",
] as const;
export type ContactOutcome = (typeof CONTACT_OUTCOMES)[number];

export const OUTCOME_LABELS: Record<ContactOutcome, string> = {
  called: "Liguei",
  messaged: "Mandei mensagem",
  rebooked: "Remarcou",
  no_answer: "Não atendeu",
};

/** O que fica escrito depois («Ligou a Ana às 14:20»). */
const OUTCOME_DONE: Record<ContactOutcome, string> = {
  called: "Contactado por telefone",
  messaged: "Mensagem enviada",
  rebooked: "Remarcou",
  no_answer: "Não atendeu",
};

/** Dias que o cliente fica na lista (igual a `private.no_show_contact_days()`). */
export const CONTACT_DAYS = 7;

export function isContactOutcome(v: unknown): v is ContactOutcome {
  return (
    typeof v === "string" && (CONTACT_OUTCOMES as readonly string[]).includes(v)
  );
}

/** Só «Não atendeu» deixa o cliente na lista. */
export function closesFollowup(o: ContactOutcome): boolean {
  return o !== "no_answer";
}

/** «hoje», «ontem», «amanhã» ou «a 18/12». */
export function relativeDay(iso: string, now: Date): string {
  const key = dateKeyOf(new Date(iso));
  const today = dateKeyOf(now);
  if (key === today) return "hoje";
  if (key === addDays(today, -1)) return "ontem";
  if (key === addDays(today, 1)) return "amanhã";
  return `a ${formatDateKey(key).slice(0, 5)}`;
}

/** «Faltou ontem às 10:00» / «Desmarcou tarde a 18/12 (consulta às 09:30)». */
export function followupWhat(
  status: string,
  startsAt: string,
  now: Date,
): string {
  const when = `${relativeDay(startsAt, now)} às ${formatHour(new Date(startsAt))}`;
  return status === "no_show"
    ? `Faltou ${when}`
    : `Desmarcou tarde (consulta ${when})`;
}

/** «Não atendeu 2 vezes · última por Ana às 14:20 de hoje». Vazio sem tentativas. */
export function attemptsText(
  attempts: number,
  lastAt: string | null,
  lastBy: string | null,
  now: Date,
): string {
  if (attempts <= 0 || !lastAt) return "";
  const n = attempts === 1 ? "1 vez" : `${attempts} vezes`;
  const who = lastBy ? ` por ${lastBy}` : "";
  return `Não atendeu ${n} · última${who} ${relativeDay(lastAt, now)} às ${formatHour(new Date(lastAt))}`;
}

/** «Já tem marcação a 29/12 às 10:00» quando o cliente já voltou a marcar. */
export function nextBookingText(next: string | null, now: Date): string {
  if (!next) return "";
  return `Já tem marcação ${relativeDay(next, now)} às ${formatHour(new Date(next))}`;
}

export type ContactRecord = {
  outcome: ContactOutcome;
  createdAt: string;
  createdBy: string;
};

/** Para a janela da marcação: ainda falta contactar? E o que já se fez. */
export function contactState(
  status: string,
  startsAt: string,
  records: ContactRecord[],
  now: Date,
): { applies: boolean; open: boolean; done: ContactRecord | null } {
  const applies = status === "no_show" || status === "cancelled_late";
  const done =
    [...records].reverse().find((r) => closesFollowup(r.outcome)) ?? null;
  const start = new Date(startsAt).getTime();
  const inWindow =
    start < now.getTime() &&
    now.getTime() - start <= CONTACT_DAYS * 24 * 60 * 60 * 1000;
  return { applies, open: applies && !done && inWindow, done };
}

/** «Contactado por telefone · Ana, ontem às 14:20». */
export function recordText(r: ContactRecord, now: Date): string {
  return `${OUTCOME_DONE[r.outcome]} · ${r.createdBy}, ${relativeDay(r.createdAt, now)} às ${formatHour(new Date(r.createdAt))}`;
}

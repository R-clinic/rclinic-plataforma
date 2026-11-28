import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { QuestionnaireForm } from "@/components/portal/QuestionnaireForm";
import { isUuid } from "@/lib/agenda/booking";
import { getPortalSession } from "@/lib/portal/session";
import {
  myQuestionnaires,
  questionnaireFor,
} from "@/lib/portal/questionnaires";

export const metadata: Metadata = { title: "Questionário antes da consulta" };
export const instant = false;

const whenFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
});

export default async function QuestionnairePage({
  params,
}: PageProps<"/cliente/questionario/[id]">) {
  const session = await getPortalSession();
  if (session.state !== "ok") redirect("/cliente");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [form, list] = await Promise.all([
    questionnaireFor(id),
    myQuestionnaires(),
  ]);
  const appt = list.find((q) => q.appointmentId === id);
  if (!form) notFound();

  return (
    <>
      <Link href="/cliente" className="text-sm font-semibold underline">
        ← As minhas marcações
      </Link>
      <h1 className="text-2xl font-semibold">Antes da consulta</h1>
      {appt ? (
        <p className="text-muted first-letter:uppercase">
          {appt.serviceName}, {whenFmt.format(new Date(appt.startsAt))}
        </p>
      ) : null}
      {form.locked ? (
        <p className="rounded-xl bg-[#fbf6ec] p-3 text-sm">
          O profissional já leu as suas respostas. Para mudar alguma coisa, fale
          com a clínica.
        </p>
      ) : (
        <p className="text-sm">
          Responda com calma: ajuda o profissional a preparar a consulta. Pode
          deixar perguntas em branco.
        </p>
      )}
      <QuestionnaireForm
        appointmentId={id}
        fields={form.fields}
        initial={form.answers}
        locked={form.locked}
      />
    </>
  );
}

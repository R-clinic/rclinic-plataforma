import "server-only";
import { createClient } from "@/lib/supabase/server";
import { cleanFields } from "@/lib/clinical/forms";
import type { Answer, TemplateField } from "@/lib/clinical/types";

export type PendingQuestionnaire = {
  appointmentId: string;
  startsAt: string;
  serviceName: string;
  templateName: string;
  submittedAt: string | null;
  reviewed: boolean;
};

/** Questionários das próximas consultas do cliente com sessão. */
export async function myQuestionnaires(): Promise<PendingQuestionnaire[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("portal_questionnaires");
  return (data ?? []).map((q) => ({
    appointmentId: q.appointment_id,
    startsAt: q.starts_at,
    serviceName: q.service_name,
    templateName: q.template_name,
    submittedAt: q.submitted_at,
    reviewed: q.reviewed,
  }));
}

export type QuestionnaireForm = {
  templateName: string;
  fields: TemplateField[];
  answers: Record<string, Answer>;
  submittedAt: string | null;
  locked: boolean;
};

export async function questionnaireFor(
  appointmentId: string,
): Promise<QuestionnaireForm | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_questionnaire", {
    p_appointment: appointmentId,
  });
  if (error || !data) return null;
  const d = data as {
    template_name: string;
    fields: unknown;
    answers: Record<string, Answer>;
    submitted_at: string | null;
    locked: boolean;
  };
  return {
    templateName: d.template_name,
    fields: cleanFields(d.fields),
    answers: d.answers ?? {},
    submittedAt: d.submitted_at,
    locked: d.locked,
  };
}

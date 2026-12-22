"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/agenda/booking";
import { cleanAnswers } from "@/lib/clinical/forms";
import { questionnaireFor } from "@/lib/portal/questionnaires";

/** O cliente envia (ou muda, até ser revisto) o questionário antes da consulta. */
export async function submitQuestionnaireAction(
  appointmentId: string,
  answers: unknown,
): Promise<{ ok: boolean; message: string }> {
  if (!isUuid(appointmentId)) return { ok: false, message: "Pedido inválido." };
  const form = await questionnaireFor(appointmentId);
  if (!form) return { ok: false, message: "Questionário não encontrado." };
  if (form.locked)
    return {
      ok: false,
      message:
        "O profissional já leu o questionário. Para mudar alguma coisa, fala com a clínica.",
    };
  const clean = cleanAnswers(form.fields, answers);
  if (!Object.keys(clean).length)
    return { ok: false, message: "Responda a pelo menos uma pergunta." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_questionnaire_submit", {
    p_appointment: appointmentId,
    p_answers: clean,
  });
  if (error)
    return { ok: false, message: "Não foi possível enviar. Tente de novo." };
  refresh();
  return {
    ok: true,
    message: "Obrigado! As respostas foram enviadas para o profissional.",
  };
}

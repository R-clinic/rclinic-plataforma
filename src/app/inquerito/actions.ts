"use server";

import {
  SURVEY_CODE,
  type SurveyState,
  type SurveyValue,
  parseSurveyState,
} from "@/lib/messages/survey";
import { createPublicClient } from "@/lib/supabase/public";

/** Resposta ao inquérito (sem sessão). A BD valida cada pergunta e só aceita uma resposta. */
export async function surveyAnswerAction(
  code: string,
  answers: Record<string, SurveyValue>,
): Promise<SurveyState> {
  if (!SURVEY_CODE.test(code) || !answers || typeof answers !== "object")
    return "invalid";
  const { data, error } = await createPublicClient().rpc("survey_answer", {
    p_code: code,
    p_answers: answers,
  });
  if (error) return "invalid";
  return parseSurveyState(data);
}

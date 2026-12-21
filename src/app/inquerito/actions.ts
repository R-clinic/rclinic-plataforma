"use server";

import {
  SURVEY_CODE,
  type SurveyState,
  parseSurveyState,
} from "@/lib/messages/survey";
import { createPublicClient } from "@/lib/supabase/public";

/** Resposta ao inquérito (sem sessão). A BD valida e só aceita uma resposta. */
export async function surveyAnswerAction(
  code: string,
  score: number,
  comment: string,
): Promise<SurveyState> {
  if (
    !SURVEY_CODE.test(code) ||
    !Number.isInteger(score) ||
    score < 0 ||
    score > 10
  )
    return "invalid";
  const { data, error } = await createPublicClient().rpc("survey_answer", {
    p_code: code,
    p_score: score,
    p_comment: comment.slice(0, 1000),
  });
  if (error) return "invalid";
  return parseSurveyState(data);
}

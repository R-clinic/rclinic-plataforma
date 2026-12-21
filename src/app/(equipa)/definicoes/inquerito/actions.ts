"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  parseSurveyQuestionList,
  type SurveyQuestionInput,
} from "@/lib/messages/survey";
import { isUuid } from "@/lib/agenda/booking";

type Result = { ok: boolean; message: string };

/**
 * Grava a lista de perguntas pela ordem dada. As perguntas não se apagam: desligam-se
 * (as respostas antigas guardam a sua cópia). O RLS exige `messages.manage`.
 */
export async function saveSurveyQuestions(
  input: SurveyQuestionInput[],
): Promise<Result> {
  if (!Array.isArray(input)) return { ok: false, message: "Lista inválida." };
  const parsed = parseSurveyQuestionList(
    input.map((r) => ({
      id: typeof r?.id === "string" && isUuid(r.id) ? r.id : null,
      kind: r?.kind,
      label: String(r?.label ?? ""),
      active: r?.active === true,
      core: r?.core === true,
    })),
  );
  if (!parsed.ok) return { ok: false, message: parsed.error };
  const supabase = await createClient();
  for (const [i, r] of parsed.rows.entries()) {
    const row = {
      kind: r.kind,
      label: r.label,
      sort: (i + 1) * 10,
      is_active: r.active,
    };
    const { error } = r.id
      ? await supabase
          .from("survey_questions")
          .update(r.core ? { label: r.label, sort: 0 } : row)
          .eq("id", r.id)
      : await supabase.from("survey_questions").insert(row);
    if (error)
      return {
        ok: false,
        message:
          error.hint === "survey_question_kind"
            ? `«${r.label}» já tem respostas: o tipo não pode mudar (crie uma pergunta nova).`
            : error.code === "42501"
              ? "Não tens permissão para mudar o inquérito."
              : "Não foi possível guardar as perguntas.",
      };
  }
  refresh();
  return { ok: true, message: "Perguntas guardadas." };
}

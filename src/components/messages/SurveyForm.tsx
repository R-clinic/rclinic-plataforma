"use client";

import { useId, useState, useTransition } from "react";
import { surveyAnswerAction } from "@/app/inquerito/actions";
import {
  SURVEY_QUESTION,
  type SurveyState,
  surveyResultText,
} from "@/lib/messages/survey";

/** Nota de 0 a 10 (botões) e comentário opcional; envia uma vez. */
export function SurveyForm({ code }: { code: string }) {
  const id = useId();
  const [score, setScore] = useState<number | null>(null);
  const [comment, setComment] = useState("");
  const [result, setResult] = useState<SurveyState | null>(null);
  const [pending, start] = useTransition();

  if (result)
    return (
      <p
        role="status"
        data-testid="survey-result"
        className="shadow-card rounded-[22px] bg-white p-5 text-lg"
      >
        {surveyResultText(result)}
      </p>
    );

  return (
    <form
      className="shadow-card flex flex-col gap-5 rounded-[22px] bg-white p-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (score === null) return;
        start(async () =>
          setResult(await surveyAnswerAction(code, score, comment)),
        );
      }}
    >
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 font-semibold text-[#083050]">
          {SURVEY_QUESTION}
        </legend>
        <div
          role="radiogroup"
          aria-label="Nota de 0 a 10"
          className="grid grid-cols-6 gap-2 sm:grid-cols-11"
        >
          {Array.from({ length: 11 }, (_, n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={score === n}
              onClick={() => setScore(n)}
              className={`h-11 rounded-xl text-base font-semibold tabular-nums ${
                score === n
                  ? "bg-[#083050] text-white"
                  : "bg-[#f1f4f8] text-[#083050] hover:bg-[#e3e9f1]"
              }`}
            >
              {n}
            </button>
          ))}
        </div>
        <div className="flex justify-between text-xs text-[#5b6b7a]">
          <span>0 = nada provável</span>
          <span>10 = muito provável</span>
        </div>
      </fieldset>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-c`} className="font-semibold text-[#083050]">
          Quer deixar um comentário? (opcional)
        </label>
        <textarea
          id={`${id}-c`}
          value={comment}
          maxLength={1000}
          rows={4}
          onChange={(e) => setComment(e.target.value)}
          className="rounded-xl bg-[#f6f5f1] p-3 shadow-[inset_0_0_0_1px_#e6e2d9]"
        />
        <p className="text-sm text-[#5b6b7a]">
          Por favor, não escreva aqui informações sobre a sua saúde.
        </p>
      </div>
      <button
        type="submit"
        disabled={score === null || pending}
        className="h-12 rounded-xl bg-[#083050] px-5 font-semibold text-white disabled:opacity-50"
      >
        Enviar resposta
      </button>
    </form>
  );
}

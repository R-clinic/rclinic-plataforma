"use client";

import { useId, useState, useTransition } from "react";
import { surveyAnswerAction } from "@/app/inquerito/actions";
import {
  type SurveyQuestion,
  type SurveyState,
  type SurveyValue,
  surveyPayload,
  surveyResultText,
} from "@/lib/messages/survey";

const choice = (on: boolean) =>
  `h-11 rounded-xl text-base font-semibold tabular-nums ${
    on
      ? "bg-[#083050] text-white"
      : "bg-[#f1f4f8] text-[#083050] hover:bg-[#e3e9f1]"
  }`;

/** As perguntas ativas do inquérito; só a de 0 a 10 é obrigatória. Envia uma vez. */
export function SurveyForm({
  code,
  questions,
}: {
  code: string;
  questions: SurveyQuestion[];
}) {
  const id = useId();
  const [answers, setAnswers] = useState<Record<string, SurveyValue>>({});
  const [result, setResult] = useState<SurveyState | null>(null);
  const [pending, start] = useTransition();
  const payload = surveyPayload(questions, answers);
  const set = (q: string, v: SurveyValue) =>
    setAnswers((a) => ({ ...a, [q]: v }));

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
      className="shadow-card flex flex-col gap-6 rounded-[22px] bg-white p-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!payload) return;
        start(async () => setResult(await surveyAnswerAction(code, payload)));
      }}
    >
      {questions.map((q, i) =>
        q.kind === "text" ? (
          <div key={q.id} className="flex flex-col gap-1.5">
            <label
              htmlFor={`${id}-${i}`}
              className="font-semibold text-[#083050]"
            >
              {q.label} <span className="font-normal">(opcional)</span>
            </label>
            <textarea
              id={`${id}-${i}`}
              value={
                typeof answers[q.id] === "string" ? String(answers[q.id]) : ""
              }
              maxLength={1000}
              rows={4}
              onChange={(e) => set(q.id, e.target.value)}
              className="rounded-xl bg-[#f6f5f1] p-3 shadow-[inset_0_0_0_1px_#e6e2d9]"
            />
            <p className="text-sm text-[#5b6b7a]">
              Por favor, não escreva aqui informações sobre a sua saúde.
            </p>
          </div>
        ) : (
          <fieldset
            key={q.id}
            className="flex flex-col gap-3"
            data-testid="survey-question"
          >
            <legend className="mb-3 font-semibold text-[#083050]">
              {q.label}
              {!q.core && <span className="font-normal"> (opcional)</span>}
            </legend>
            {q.kind === "nps" && (
              <>
                <div
                  role="radiogroup"
                  aria-label={q.core ? "Nota de 0 a 10" : q.label}
                  className="grid grid-cols-6 gap-2 sm:grid-cols-11"
                >
                  {Array.from({ length: 11 }, (_, n) => (
                    <button
                      key={n}
                      type="button"
                      role="radio"
                      aria-checked={answers[q.id] === n}
                      onClick={() => set(q.id, n)}
                      className={choice(answers[q.id] === n)}
                    >
                      {n}
                    </button>
                  ))}
                </div>
                <div className="flex justify-between text-xs text-[#5b6b7a]">
                  <span>0 = nada provável</span>
                  <span>10 = muito provável</span>
                </div>
              </>
            )}
            {q.kind === "stars" && (
              <div
                role="radiogroup"
                aria-label={q.label}
                className="flex gap-1.5"
              >
                {[1, 2, 3, 4, 5].map((n) => {
                  const v = answers[q.id];
                  const on = typeof v === "number" && v >= n;
                  return (
                    <button
                      key={n}
                      type="button"
                      role="radio"
                      aria-checked={v === n}
                      aria-label={`${n} de 5`}
                      onClick={() => set(q.id, n)}
                      className={`h-11 w-11 rounded-xl text-2xl leading-none ${
                        on
                          ? "bg-[#083050] text-white"
                          : "bg-[#f1f4f8] text-[#9aa7b4] hover:bg-[#e3e9f1]"
                      }`}
                    >
                      ★
                    </button>
                  );
                })}
              </div>
            )}
            {q.kind === "yesno" && (
              <div
                role="radiogroup"
                aria-label={q.label}
                className="grid max-w-xs grid-cols-2 gap-2"
              >
                {[
                  [true, "Sim"],
                  [false, "Não"],
                ].map(([v, t]) => (
                  <button
                    key={String(t)}
                    type="button"
                    role="radio"
                    aria-checked={answers[q.id] === v}
                    onClick={() => set(q.id, v as boolean)}
                    className={choice(answers[q.id] === v)}
                  >
                    {t}
                  </button>
                ))}
              </div>
            )}
          </fieldset>
        ),
      )}
      <button
        type="submit"
        disabled={!payload || pending}
        className="h-12 rounded-xl bg-[#083050] px-5 font-semibold text-white disabled:opacity-50"
      >
        Enviar resposta
      </button>
    </form>
  );
}

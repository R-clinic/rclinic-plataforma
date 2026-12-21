"use client";

import { useId, useState } from "react";
import { saveSurveyQuestions } from "@/app/(equipa)/definicoes/inquerito/actions";
import {
  SURVEY_KINDS,
  type SurveyKind,
  type SurveyQuestionInput,
} from "@/lib/messages/survey";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "@/components/settings/useSave";

type Row = SurveyQuestionInput & { key: string };

/** Lista editável das perguntas: texto, tipo, ordem e ligada/desligada. */
export function SurveyQuestionsForm({
  initial,
}: {
  initial: SurveyQuestionInput[];
}) {
  const id = useId();
  const [rows, setRows] = useState<Row[]>(
    initial.map((r) => ({ ...r, key: r.id ?? crypto.randomUUID() })),
  );
  const { msg, pending, run, clear } = useSave();
  const change = (key: string, patch: Partial<Row>) => {
    clear();
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };
  const move = (i: number, d: -1 | 1) => {
    clear();
    setRows((rs) => {
      const j = i + d;
      if (j < 1 || j >= rs.length || i < 1) return rs; // a principal fica no topo
      const out = [...rs];
      [out[i], out[j]] = [out[j], out[i]];
      return out;
    });
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() =>
          saveSurveyQuestions(
            rows.map((r) => ({
              id: r.id,
              kind: r.kind,
              label: r.label,
              active: r.active,
              core: r.core,
            })),
          ),
        );
      }}
    >
      <ol className="flex flex-col gap-3" data-testid="survey-questions-list">
        {rows.map((r, i) => (
          <li
            key={r.key}
            data-testid="survey-question-row"
            className={`shadow-card flex flex-col gap-3 rounded-2xl bg-white p-4 ${r.active ? "" : "bg-[#f6f5f1]"}`}
          >
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={`${id}-${r.key}-l`}
                className="text-sm font-semibold"
              >
                Pergunta {i + 1}
                {r.core ? " · principal, fica sempre" : ""}
                {!r.active ? " · desligada" : ""}
              </label>
              <input
                id={`${id}-${r.key}-l`}
                className={inputCls}
                value={r.label}
                maxLength={200}
                onChange={(e) => change(r.key, { label: e.target.value })}
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label
                className="flex items-center gap-2 text-sm"
                htmlFor={`${id}-${r.key}-k`}
              >
                <span className="font-semibold">Resposta</span>
                <select
                  id={`${id}-${r.key}-k`}
                  className={inputCls}
                  value={r.kind}
                  disabled={r.core}
                  onChange={(e) =>
                    change(r.key, { kind: e.target.value as SurveyKind })
                  }
                >
                  {SURVEY_KINDS.filter((k) => r.core || k.value !== "nps").map(
                    (k) => (
                      <option key={k.value} value={k.value}>
                        {k.label}
                      </option>
                    ),
                  )}
                </select>
              </label>
              {!r.core && (
                <>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="size-5 accent-[#083050]"
                      checked={r.active}
                      onChange={(e) =>
                        change(r.key, { active: e.target.checked })
                      }
                    />
                    Ligada
                  </label>
                  <span className="ml-auto flex gap-2">
                    <button
                      type="button"
                      className={btnSecondary}
                      onClick={() => move(i, -1)}
                      disabled={i <= 1}
                      aria-label={`Subir a pergunta ${i + 1}`}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className={btnSecondary}
                      onClick={() => move(i, 1)}
                      disabled={i === rows.length - 1}
                      aria-label={`Descer a pergunta ${i + 1}`}
                    >
                      ↓
                    </button>
                  </span>
                </>
              )}
            </div>
          </li>
        ))}
      </ol>
      <button
        type="button"
        className={`${btnSecondary} self-start`}
        onClick={() => {
          clear();
          setRows((rs) => [
            ...rs,
            {
              key: crypto.randomUUID(),
              id: null,
              kind: "stars",
              label: "",
              active: true,
              core: false,
            },
          ]);
        }}
      >
        + Juntar pergunta
      </button>
      <p className="text-sm text-[#5b6b7a]">
        As perguntas não se apagam: desligue as que não quiser. Não pergunte
        pelo estado de saúde (por exemplo «sente-se melhor?»): é um dado de
        saúde.
      </p>
      <SaveMessage msg={msg} testId="survey-questions-result" />
      <button
        type="submit"
        disabled={pending}
        className={`${btnPrimary} self-start`}
      >
        Guardar perguntas
      </button>
    </form>
  );
}

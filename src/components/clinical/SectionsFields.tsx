"use client";

import { useId } from "react";
import {
  PROGNOSIS_LABEL,
  type ClinicalSections,
  type Prognosis,
} from "@/lib/clinical/types";

const area =
  "rounded-xl border-0 bg-[#f6f5f1] shadow-[inset_0_0_0_1px_#e6e2d9] p-3 font-normal";
const input =
  "h-11 w-full rounded-xl border-0 bg-[#f6f5f1] shadow-[inset_0_0_0_1px_#e6e2d9] px-3 font-normal";

type Values = Omit<ClinicalSections, "plan_sessions"> & {
  plan_sessions?: string;
};

/** Diagnóstico, objetivos, plano de intervenção e prognóstico (texto livre). */
export function SectionsFields({
  value,
  onChange,
  prefilledFrom,
}: {
  value: Values;
  onChange: (v: Values) => void;
  /** "Vem da avaliação de 01/10 (Ana)": a reavaliação começa com o atual. */
  prefilledFrom?: string;
}) {
  const uid = useId();
  const set = <K extends keyof Values>(k: K, v: Values[K]) =>
    onChange({ ...value, [k]: v });
  const text = (k: keyof Values, label: string, rows = 2, max = 2000) => (
    <div className="flex flex-col gap-1 text-sm">
      <label htmlFor={`${uid}-${k}`} className="font-semibold">
        {label}
      </label>
      <textarea
        id={`${uid}-${k}`}
        rows={rows}
        maxLength={max}
        className={area}
        value={(value[k] as string | undefined) ?? ""}
        onChange={(e) => set(k, e.target.value)}
      />
    </div>
  );
  return (
    <div className="flex flex-col gap-4">
      {prefilledFrom ? (
        <p className="text-muted text-xs">
          {prefilledFrom} Atualiza o que mudou.
        </p>
      ) : null}
      <fieldset className="flex flex-col gap-3 rounded-xl bg-[#f6f5f1] p-3">
        <legend className="px-1 font-semibold">Diagnóstico</legend>
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={`${uid}-dp`} className="font-semibold">
            Diagnóstico primário
          </label>
          <input
            id={`${uid}-dp`}
            className={input}
            maxLength={300}
            value={value.diagnosis_primary ?? ""}
            onChange={(e) => set("diagnosis_primary", e.target.value)}
          />
        </div>
        {text("diagnosis_secondary", "Diagnósticos secundários", 2, 1000)}
      </fieldset>
      <fieldset className="flex flex-col gap-3 rounded-xl bg-[#f6f5f1] p-3">
        <legend className="px-1 font-semibold">Objetivos</legend>
        {text("goals_short", "Objetivos a curto prazo")}
        {text("goals_long", "Objetivos a longo prazo")}
      </fieldset>
      <fieldset className="flex flex-col gap-3 rounded-xl bg-[#f6f5f1] p-3">
        <legend className="px-1 font-semibold">Plano de intervenção</legend>
        {text("plan", "O que se vai fazer", 3, 4000)}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1 text-sm">
            <label htmlFor={`${uid}-pf`} className="font-semibold">
              Frequência
            </label>
            <input
              id={`${uid}-pf`}
              className={input}
              maxLength={80}
              placeholder="Ex.: 2x por semana"
              value={value.plan_frequency ?? ""}
              onChange={(e) => set("plan_frequency", e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1 text-sm">
            <label htmlFor={`${uid}-ps`} className="font-semibold">
              N.º de sessões previsto
            </label>
            <input
              id={`${uid}-ps`}
              className={input}
              inputMode="numeric"
              value={value.plan_sessions ?? ""}
              onChange={(e) =>
                set(
                  "plan_sessions",
                  e.target.value.replace(/\D/g, "").slice(0, 3),
                )
              }
            />
          </div>
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-3 rounded-xl bg-[#f6f5f1] p-3">
        <legend className="px-1 font-semibold">Prognóstico</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {(Object.keys(PROGNOSIS_LABEL) as Prognosis[]).map((p) => (
            <label key={p} className="flex items-center gap-2">
              <input
                type="radio"
                name={`${uid}-prog`}
                checked={value.prognosis === p}
                onChange={() => set("prognosis", p)}
              />
              {PROGNOSIS_LABEL[p]}
            </label>
          ))}
          {value.prognosis ? (
            <button
              type="button"
              className="text-sm underline"
              onClick={() => set("prognosis", undefined)}
            >
              Limpar
            </button>
          ) : null}
        </div>
        {text(
          "prognosis_notes",
          "Notas (fatores que podem ajudar ou atrasar)",
          2,
          1000,
        )}
      </fieldset>
    </div>
  );
}

export function sectionsToValues(
  s: ClinicalSections | null | undefined,
): Values {
  if (!s) return {};
  const { plan_sessions, ...rest } = s;
  return {
    ...rest,
    plan_sessions: plan_sessions ? String(plan_sessions) : undefined,
  };
}

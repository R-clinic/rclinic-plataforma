"use client";

import { useState } from "react";
import { savePilatesSettings } from "@/app/(equipa)/aulas/actions";
import {
  btnPrimary,
  inputCls,
  SaveMessage,
  useSave,
} from "@/components/settings/useSave";

type V = {
  cancelNoticeHours: string;
  makeupValidMonths: string;
  sessionOfferHours: string;
  spotOfferHours: string;
  weeksAhead: string;
  weeksPerMonth: string;
  monthlyDueDay: string;
};

const FIELDS: { k: keyof V; label: string; suffix: string }[] = [
  {
    k: "cancelNoticeHours",
    label: "Desmarcar com reposição até",
    suffix: "horas antes da aula",
  },
  {
    k: "makeupValidMonths",
    label: "A reposição vale durante",
    suffix: "mês(es)",
  },
  {
    k: "sessionOfferHours",
    label: "Vaga numa aula: o 1.º da lista tem",
    suffix: "hora(s) para aceitar",
  },
  {
    k: "spotOfferHours",
    label: "Lugar fixo livre: o 1.º da lista tem",
    suffix: "horas para aceitar",
  },
  {
    k: "weeksPerMonth",
    label: "A mensalidade inclui, por cada vez por semana,",
    suffix: "aulas por mês",
  },
  {
    k: "monthlyDueDay",
    label: "Mensalidade por pagar conta como dívida a partir do dia",
    suffix: "do mês",
  },
  {
    k: "weeksAhead",
    label: "Criar as aulas com",
    suffix: "semanas de antecedência",
  },
];

export function PilatesSettingsForm({ initial }: { initial: V }) {
  const [v, setV] = useState(initial);
  const { msg, pending, run, clear } = useSave();
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => savePilatesSettings(v));
      }}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {FIELDS.map((f) => (
          <label key={f.k} className="flex flex-col gap-1 text-sm">
            <span className="font-semibold">{f.label}</span>
            <span className="flex items-center gap-2">
              <input
                inputMode="numeric"
                className={`${inputCls} w-24`}
                value={v[f.k]}
                onChange={(e) => {
                  clear();
                  setV((s) => ({ ...s, [f.k]: e.target.value }));
                }}
              />
              {f.suffix}
            </span>
          </label>
        ))}
      </div>
      <p className="text-muted text-sm">
        Se a aula começar antes de acabar o prazo da vaga, avisam-se todos os da
        lista e fica quem aceitar primeiro.
      </p>
      <SaveMessage msg={msg} testId="pilates-settings-result" />
      <button
        type="submit"
        disabled={pending}
        className={`${btnPrimary} self-start`}
      >
        Guardar
      </button>
    </form>
  );
}

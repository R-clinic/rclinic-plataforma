"use client";

import { useId, useState } from "react";
import { setClientConsent } from "@/app/(equipa)/definicoes/mensagens/actions";
import {
  type ConsentPurpose,
  type ConsentSource,
  PURPOSE_HELP,
  PURPOSE_LABEL,
  SOURCE_LABEL,
} from "@/lib/messages/labels";
import {
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "@/components/settings/useSave";

export type ConsentState = {
  purpose: ConsentPurpose;
  granted: boolean;
  source: ConsentSource | null;
  updated_at: string | null;
  recorded_by_name: string | null;
};

const day = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/** Ficha do cliente → Comunicações: o que o cliente aceita receber (com histórico). */
export function ClientConsentsPanel({
  clientId,
  states,
  canManage,
}: {
  clientId: string;
  states: ConsentState[];
  canManage: boolean;
}) {
  const { msg, pending, run } = useSave();
  const [source, setSource] = useState<ConsentSource>("reception");
  const id = useId();
  return (
    <section aria-labelledby={`${id}-t`} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${id}-t`} className="text-lg font-semibold">
          Comunicações
        </h2>
        {canManage ? (
          <label
            className="flex items-center gap-2 text-sm"
            htmlFor={`${id}-src`}
          >
            O cliente disse
            <select
              id={`${id}-src`}
              className={`${inputCls} h-9 w-36`}
              value={source}
              onChange={(e) =>
                setSource(e.target.value === "paper" ? "paper" : "reception")
              }
            >
              <option value="reception">na receção</option>
              <option value="paper">em papel</option>
            </select>
          </label>
        ) : null}
      </div>
      <ul
        aria-label="Comunicações"
        className="shadow-card divide-y divide-[#ece9e2] rounded-2xl bg-white"
      >
        {states.map((s) => (
          <li
            key={s.purpose}
            className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm"
          >
            <div className="min-w-56 flex-1">
              <p className="font-semibold">{PURPOSE_LABEL[s.purpose]}</p>
              <p className="text-muted">
                {s.updated_at
                  ? `${s.granted ? "Aceitou" : "Recusou"} ${s.source ? SOURCE_LABEL[s.source] : ""} a ${day.format(new Date(s.updated_at))}${s.recorded_by_name ? ` (registado por ${s.recorded_by_name})` : ""}`
                  : PURPOSE_HELP[s.purpose]}
              </p>
            </div>
            <span
              data-testid={`consent-${s.purpose}`}
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.granted ? "bg-[#e8f4ee] text-[#1f5139]" : "bg-[#f3f0ea] text-[#4a5b6b]"}`}
            >
              {s.granted ? "Sim" : "Não"}
            </span>
            {canManage ? (
              <button
                type="button"
                disabled={pending}
                className={btnSecondary}
                aria-label={`${s.granted ? "Retirar" : "Dar"} consentimento: ${PURPOSE_LABEL[s.purpose]}`}
                onClick={() =>
                  run(() =>
                    setClientConsent({
                      clientId,
                      purpose: s.purpose,
                      granted: !s.granted,
                      source,
                    }),
                  )
                }
              >
                {s.granted ? "Já não quer" : "Aceita"}
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      <SaveMessage msg={msg} testId="consent-result" />
    </section>
  );
}

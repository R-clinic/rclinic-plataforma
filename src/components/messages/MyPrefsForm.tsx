"use client";

import { useState } from "react";
import { setMyMessagePref } from "@/app/cliente/message-actions";
import { type ConsentPurpose, PURPOSE_LABEL } from "@/lib/messages/labels";
import { SaveMessage, useSave } from "@/components/settings/useSave";

const HELP: Partial<Record<ConsentPurpose, string>> = {
  reminders:
    "Um SMS e um email na véspera de cada consulta, e avisos quando abre vaga numa aula.",
  marketing_sms: "Promoções e novidades da clínica, de vez em quando.",
  marketing_email: "Promoções e novidades da clínica, de vez em quando.",
  surveys: "Algumas perguntas depois da consulta, para melhorarmos.",
};

/** Área de cliente: o que quero receber. Cada mudança fica registada. */
export function MyPrefsForm({
  prefs,
}: {
  prefs: { purpose: ConsentPurpose; granted: boolean }[];
}) {
  const { msg, pending, run } = useSave();
  // Mostra logo a escolha; se a gravação falhar, volta atrás.
  const [state, setState] = useState(() =>
    Object.fromEntries(prefs.map((p) => [p.purpose, p.granted])),
  );
  return (
    <div className="flex flex-col gap-3">
      <ul
        aria-label="As minhas preferências"
        className="shadow-card divide-y divide-[#ece9e2] rounded-2xl bg-white"
      >
        {prefs.map((p) => (
          <li key={p.purpose}>
            <label className="flex items-start gap-3 px-4 py-3">
              <input
                type="checkbox"
                className="mt-1 size-5"
                checked={state[p.purpose] ?? p.granted}
                disabled={pending}
                onChange={(e) => {
                  const v = e.target.checked;
                  setState((s) => ({ ...s, [p.purpose]: v }));
                  run(async () => {
                    const r = await setMyMessagePref(p.purpose, v);
                    if (!r.ok) setState((s) => ({ ...s, [p.purpose]: !v }));
                    return r;
                  });
                }}
              />
              <span>
                <span className="block font-semibold">
                  {PURPOSE_LABEL[p.purpose]}
                </span>
                <span className="text-muted text-sm">{HELP[p.purpose]}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <SaveMessage msg={msg} testId="prefs-result" />
    </div>
  );
}

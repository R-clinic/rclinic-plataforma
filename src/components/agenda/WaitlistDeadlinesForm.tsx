"use client";

import { useState } from "react";
import { saveWaitlistDeadlines } from "@/app/(equipa)/agenda/espera/actions";
import {
  btnPrimary,
  inputCls,
  SaveMessage,
  useSave,
} from "@/components/settings/useSave";
import {
  URGENCIES,
  URGENCY_LABELS,
  type WaitlistUrgency,
} from "@/lib/agenda/waitlist";

type V = Record<WaitlistUrgency, string>;

export function WaitlistDeadlinesForm({ initial }: { initial: V }) {
  const [v, setV] = useState(initial);
  const { msg, pending, run, clear } = useSave();
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveWaitlistDeadlines(v));
      }}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {URGENCIES.map((u) => (
          <label key={u} className="flex flex-col gap-1 text-sm">
            <span className="font-semibold">{URGENCY_LABELS[u]}</span>
            <span className="flex items-center gap-2">
              <input
                inputMode="numeric"
                className={`${inputCls} w-24`}
                value={v[u]}
                placeholder={u === "low" ? "—" : undefined}
                onChange={(e) => {
                  clear();
                  setV((s) => ({ ...s, [u]: e.target.value }));
                }}
              />
              {u === "low" ? "dias (vazio = sem prazo)" : "dias"}
            </span>
          </label>
        ))}
      </div>
      <SaveMessage msg={msg} />
      <button
        type="submit"
        className={`${btnPrimary} self-start`}
        disabled={pending}
      >
        Guardar
      </button>
    </form>
  );
}

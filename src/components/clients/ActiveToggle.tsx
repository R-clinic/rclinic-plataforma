"use client";

import { useState, useTransition } from "react";
import { setClientActive } from "@/app/(equipa)/clientes/actions";

/** Desativar a ficha (não se apaga: fica no histórico) ou voltar a ativá-la. */
export function ActiveToggle({ id, active }: { id: string; active: boolean }) {
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function apply(next: boolean) {
    setError(null);
    startTransition(async () => {
      const r = await setClientActive(id, next);
      if (!r.ok) setError(r.message ?? "Não foi possível guardar.");
      setConfirm(false);
    });
  }

  if (!active) {
    return (
      <button
        type="button"
        disabled={pending}
        onClick={() => apply(true)}
        className="h-11 rounded-xl border border-[#083050] bg-white px-4 font-semibold text-[#083050]"
      >
        Reativar ficha
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {confirm ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#fdecec] p-3 text-sm">
          <span>
            Desativar? Deixa de aparecer nas pesquisas; o histórico mantém-se.
          </span>
          <button
            type="button"
            disabled={pending}
            onClick={() => apply(false)}
            className="h-10 rounded-lg bg-[#9b1c1c] px-3 font-semibold text-white"
          >
            Sim, desativar
          </button>
          <button
            type="button"
            onClick={() => setConfirm(false)}
            className="h-10 rounded-lg border border-[#d5dbe2] bg-white px-3 font-semibold"
          >
            Não
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirm(true)}
          className="h-11 rounded-xl border border-[#d5dbe2] bg-white px-4 font-semibold text-[#9b1c1c]"
        >
          Desativar ficha
        </button>
      )}
      {error ? (
        <p role="alert" className="text-sm text-[#8a1c1c]">
          {error}
        </p>
      ) : null}
    </div>
  );
}

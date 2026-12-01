"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { openWithReason } from "@/app/(equipa)/clientes/[id]/clinica/actions";

/** Quem não acompanha o utente só abre a ficha depois de indicar o motivo (fica registado). */
export function ReasonGate({ clientId }: { clientId: string }) {
  const uid = useId();
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="shadow-card flex flex-col gap-3 rounded-2xl bg-white p-5"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const r = await openWithReason(clientId, reason);
          if (r.ok) router.refresh();
          else setError(r.message);
        });
      }}
    >
      <h2 className="text-lg font-semibold">Não acompanhas este utente</h2>
      <p className="text-sm text-[#33475a]">
        Só quem tem ou teve marcações com o utente (ou está num acompanhamento)
        vê a ficha clínica. Se precisas de a consultar, indica o motivo: fica
        registado, podes ler durante 12 horas e não podes escrever. As notas de
        especialidades reservadas (Psicologia) continuam fechadas.
      </p>
      <div className="flex flex-col gap-1 text-sm">
        <label htmlFor={`${uid}-r`} className="font-semibold">
          Motivo
        </label>
        <input
          id={`${uid}-r`}
          className="h-11 rounded-xl border-0 bg-[#f6f5f1] px-3 shadow-[inset_0_0_0_1px_#e6e2d9]"
          maxLength={300}
          placeholder="Ex.: substituição da colega na sessão de hoje"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </div>
      {error ? (
        <p
          role="alert"
          className="rounded-xl bg-[#fdecec] p-3 text-sm text-[#8a1c1c]"
        >
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="h-11 self-start rounded-xl bg-[#083050] px-5 font-semibold text-white disabled:opacity-60"
      >
        Abrir a ficha (fica registado)
      </button>
    </form>
  );
}

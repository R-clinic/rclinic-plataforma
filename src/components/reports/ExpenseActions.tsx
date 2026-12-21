"use client";

import { useState } from "react";
import {
  changeRecurring,
  stopRecurring,
  voidExpense,
} from "@/app/(equipa)/relatorios/despesas/actions";
import { parseEurosToCents } from "@/lib/money";
import {
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "@/components/settings/useSave";

/** «Anular» com motivo (as despesas não se apagam). */
export function VoidExpenseButton({
  id,
  label,
}: {
  id: string;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const { msg, pending, run } = useSave();
  if (!open)
    return (
      <button
        type="button"
        className="self-start text-sm font-semibold text-[#083050] underline-offset-2 hover:underline"
        aria-label={`Anular ${label}`}
        onClick={() => setOpen(true)}
      >
        Anular
      </button>
    );
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <input
          className={`${inputCls} h-10 min-w-0 flex-1`}
          aria-label={`Motivo para anular ${label}`}
          placeholder="Motivo (ex.: valor errado)"
          maxLength={200}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        <button
          type="button"
          disabled={pending}
          className={btnSecondary}
          onClick={() => run(() => voidExpense(id, reason))}
        >
          Confirmar
        </button>
        <button
          type="button"
          className="text-sm text-[#5b6b7a]"
          onClick={() => setOpen(false)}
        >
          Não
        </button>
      </div>
      <SaveMessage msg={msg} />
    </div>
  );
}

/** Despesa fixa: mudar o valor a partir de um mês, ou parar. */
export function RecurringActions({
  id,
  label,
  month,
  ended,
}: {
  id: string;
  label: string;
  /** Mês aberto na página ("AAAA-MM-01"): sugestão para a mudança. */
  month: string;
  /** Já tem último mês: só mostra a mensagem. */
  ended?: boolean;
}) {
  const [mode, setMode] = useState<null | "change" | "stop">(null);
  const [amount, setAmount] = useState("");
  const [when, setWhen] = useState(month.slice(0, 7));
  const { msg, pending, run } = useSave();
  // Parada: sem botões, mas a mensagem fica (o componente não desaparece
  // quando a página se atualiza logo a seguir a «Parar»).
  if (ended) return <SaveMessage msg={msg} />;
  if (!mode)
    return (
      <div className="flex gap-3 text-sm font-semibold text-[#083050]">
        <button
          type="button"
          aria-label={`Mudar valor de ${label}`}
          onClick={() => setMode("change")}
        >
          Mudar valor
        </button>
        <button
          type="button"
          aria-label={`Parar ${label}`}
          onClick={() => setMode("stop")}
        >
          Parar
        </button>
      </div>
    );
  return (
    <div className="flex flex-col gap-2 text-sm">
      <div className="flex flex-wrap items-end gap-2">
        {mode === "change" ? (
          <label className="flex flex-col gap-1">
            Valor novo (€)
            <input
              className={`${inputCls} h-10 w-28`}
              inputMode="decimal"
              aria-label={`Valor novo de ${label}`}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
        ) : null}
        <label className="flex flex-col gap-1">
          {mode === "change" ? "A partir de" : "Último mês"}
          <input
            type="month"
            className={`${inputCls} h-10`}
            aria-label={
              mode === "change"
                ? `Mês da mudança de ${label}`
                : `Último mês de ${label}`
            }
            value={when}
            onChange={(e) => setWhen(e.target.value)}
          />
        </label>
        <button
          type="button"
          disabled={pending}
          className={btnSecondary}
          onClick={() =>
            run(async () => {
              if (mode === "stop") return stopRecurring(id, `${when}-01`);
              const c = parseEurosToCents(amount);
              if (c === null || c <= 0)
                return { ok: false, message: "Escreva o valor novo." };
              return changeRecurring(id, c, `${when}-01`);
            })
          }
        >
          Confirmar
        </button>
        <button
          type="button"
          className="h-10 text-[#5b6b7a]"
          onClick={() => setMode(null)}
        >
          Não
        </button>
      </div>
      <SaveMessage msg={msg} />
    </div>
  );
}

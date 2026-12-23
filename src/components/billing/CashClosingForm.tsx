"use client";

import { useActionState, useId, useState } from "react";
import { closeCashAction } from "@/app/(equipa)/caixa/fecho/actions";
import {
  DENOMINATIONS,
  denominationLabel,
  differenceText,
  differenceTone,
  expectedCash,
  sumDenominations,
} from "@/lib/billing/cash-closing";
import { formatCentsInput, formatEuros, parseEurosToCents } from "@/lib/money";

const field =
  "h-10 w-full rounded-lg bg-[#f6f5f1] px-3 text-right text-[15px] tabular-nums shadow-[inset_0_0_0_1px_#e6e2d9]";
const TONE = {
  ok: "bg-[#e8f4ec] text-[#1d6b3a]",
  over: "bg-[#fdf3e1] text-[#7a4a00]",
  short: "bg-[#fbe9e7] text-[#a3261b]",
};

export function CashClosingForm({
  day,
  cashIn,
  suggestedOpening,
  closedBefore,
}: {
  day: string;
  cashIn: number;
  suggestedOpening: number;
  closedBefore: boolean;
}) {
  const id = useId();
  const [state, action, pending] = useActionState(closeCashAction, null);
  const [opening, setOpening] = useState(formatCentsInput(suggestedOpening));
  const [counted, setCounted] = useState("");
  const [kept, setKept] = useState("");
  const [counts, setCounts] = useState<Record<number, string>>({});

  const openingC = parseEurosToCents(opening || "0");
  const countedC = parseEurosToCents(counted);
  const expected = openingC === null ? null : expectedCash(openingC, cashIn);
  const diff =
    expected !== null && countedC !== null ? countedC - expected : null;
  const keptC = kept.trim() ? parseEurosToCents(kept) : openingC;
  const deposit = countedC !== null && keptC !== null ? countedC - keptC : null;

  const setCount = (d: number, v: string) => {
    const next = { ...counts, [d]: v.replace(/[^\d]/g, "") };
    setCounts(next);
    const total = sumDenominations(next);
    setCounted(total ? formatCentsInput(total) : "");
  };

  return (
    <form
      action={action}
      className="flex flex-col gap-4"
      data-testid="cash-close-form"
    >
      <input type="hidden" name="day" value={day} />
      <div className="grid gap-3 sm:grid-cols-3">
        <label
          htmlFor={`${id}-o`}
          className="flex flex-col gap-1 text-[13px] font-bold"
        >
          Fundo de caixa no início do dia
          <input
            id={`${id}-o`}
            name="opening"
            inputMode="decimal"
            value={opening}
            onChange={(e) => setOpening(e.target.value)}
            className={field}
          />
          <span className="text-xs font-normal text-[#5b6b7a]">
            O que ficou na gaveta no último fecho.
          </span>
        </label>
        <div className="flex flex-col gap-1 text-[13px] font-bold">
          Recebido em dinheiro
          <div className="flex h-10 items-center justify-end rounded-lg bg-[#f1f4f8] px-3 text-[15px] tabular-nums">
            {formatEuros(cashIn)}
          </div>
          <span className="text-xs font-normal text-[#5b6b7a]">
            Pagamentos em dinheiro registados neste dia.
          </span>
        </div>
        <div className="flex flex-col gap-1 text-[13px] font-bold">
          Devia haver na gaveta
          <div
            className="flex h-10 items-center justify-end rounded-lg bg-[#f1f4f8] px-3 text-[15px] font-bold tabular-nums"
            data-testid="cash-expected"
          >
            {expected === null ? "—" : formatEuros(expected)}
          </div>
        </div>
      </div>

      <details className="rounded-xl bg-[#faf9f6] p-3 ring-1 ring-[#ece9e2]">
        <summary className="cursor-pointer text-[13px] font-bold text-[#083050]">
          Contar por notas e moedas
        </summary>
        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
          {DENOMINATIONS.map((d) => (
            <label key={d} className="flex items-center gap-2 text-[13px]">
              <span className="w-14 shrink-0 text-right font-semibold tabular-nums">
                {denominationLabel(d)}
              </span>
              <input
                aria-label={`Quantidade de ${denominationLabel(d)}`}
                inputMode="numeric"
                value={counts[d] ?? ""}
                onChange={(e) => setCount(d, e.target.value)}
                className="h-8 w-full min-w-0 rounded-md bg-white px-2 text-right tabular-nums shadow-[inset_0_0_0_1px_#e6e2d9]"
              />
            </label>
          ))}
        </div>
      </details>

      <div className="grid gap-3 sm:grid-cols-3">
        <label
          htmlFor={`${id}-c`}
          className="flex flex-col gap-1 text-[13px] font-bold"
        >
          Dinheiro contado
          <input
            id={`${id}-c`}
            name="counted"
            inputMode="decimal"
            required
            placeholder="0,00"
            value={counted}
            onChange={(e) => setCounted(e.target.value)}
            className={field}
            data-testid="cash-counted"
          />
        </label>
        <div className="flex flex-col gap-1 text-[13px] font-bold">
          Diferença
          <div
            className={`flex h-10 items-center justify-end rounded-lg px-3 text-[15px] font-bold ${diff === null ? "bg-[#f1f4f8] text-[#5b6b7a]" : TONE[differenceTone(diff)]}`}
            data-testid="cash-difference"
          >
            {diff === null ? "—" : differenceText(diff)}
          </div>
        </div>
        <label
          htmlFor={`${id}-k`}
          className="flex flex-col gap-1 text-[13px] font-bold"
        >
          Fica na caixa (fundo de amanhã)
          <input
            id={`${id}-k`}
            name="kept"
            inputMode="decimal"
            placeholder={opening || "0,00"}
            value={kept}
            onChange={(e) => setKept(e.target.value)}
            className={field}
          />
          <span
            className="text-xs font-normal text-[#5b6b7a]"
            data-testid="cash-deposit"
          >
            {deposit !== null && deposit >= 0
              ? `A retirar (cofre ou banco): ${formatEuros(deposit)}`
              : "Vazio = o mesmo fundo de hoje."}
          </span>
        </label>
      </div>

      {diff !== null && diff !== 0 ? (
        <label
          htmlFor={`${id}-r`}
          className="flex flex-col gap-1 text-[13px] font-bold"
        >
          Motivo da diferença (obrigatório)
          <input
            id={`${id}-r`}
            name="reason"
            required
            minLength={3}
            maxLength={300}
            placeholder="Ex.: troco mal dado, pagamento por registar…"
            className="h-10 rounded-lg bg-[#f6f5f1] px-3 text-[15px] shadow-[inset_0_0_0_1px_#e6e2d9]"
            data-testid="cash-reason"
          />
        </label>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="h-10 rounded-lg bg-[#083050] px-4 text-sm font-bold text-white disabled:opacity-60"
          data-testid="cash-close-submit"
        >
          {closedBefore ? "Fechar outra vez (corrigir)" : "Fechar a caixa"}
        </button>
        {state ? (
          <p
            role="status"
            className={`text-sm font-semibold ${state.ok ? "text-[#1d6b3a]" : "text-[#a3261b]"}`}
            data-testid="cash-close-message"
          >
            {state.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}

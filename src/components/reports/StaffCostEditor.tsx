"use client";

import { useId, useState } from "react";
import {
  setStaffCost,
  stopStaffCost,
} from "@/app/(equipa)/relatorios/margens/actions";
import { parseEurosToCents } from "@/lib/money";
import {
  COST_KINDS,
  MAX_PERCENT_BP,
  type CostKind,
} from "@/lib/reports/margins";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "@/components/settings/useSave";

/** Custo de um profissional: mudar a partir de um mês, ou parar. */
export function StaffCostEditor({
  staffId,
  name,
  month,
  current,
}: {
  staffId: string;
  name: string;
  /** Mês sugerido ("AAAA-MM-01"). */
  month: string;
  current: { kind: CostKind; amountCents: number } | null;
}) {
  const id = useId();
  const [mode, setMode] = useState<null | "set" | "stop">(null);
  const [kind, setKind] = useState<CostKind>(current?.kind ?? "monthly");
  const [amount, setAmount] = useState(
    current ? (current.amountCents / 100).toFixed(2).replace(".", ",") : "",
  );
  const [when, setWhen] = useState(month.slice(0, 7));
  const [note, setNote] = useState("");
  const { msg, pending, run } = useSave();

  if (!mode)
    return (
      <div className="flex flex-col gap-1">
        <div className="flex gap-3 text-sm font-semibold text-[#083050]">
          <button
            type="button"
            aria-label={`${current ? "Mudar custo" : "Definir custo"} de ${name}`}
            onClick={() => setMode("set")}
          >
            {current ? "Mudar" : "Definir custo"}
          </button>
          {current ? (
            <button
              type="button"
              aria-label={`Parar custo de ${name}`}
              onClick={() => setMode("stop")}
            >
              Parar
            </button>
          ) : null}
        </div>
        <SaveMessage msg={msg} />
      </div>
    );

  const close = () => setMode(null);
  return (
    <div className="flex flex-col gap-2 rounded-[14px] bg-[#f6f5f1] p-3 text-sm">
      {mode === "set" ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <label htmlFor={`${id}-k`} className="flex flex-col gap-1">
            Tipo
            <select
              id={`${id}-k`}
              className={`${inputCls} h-10`}
              value={kind}
              onChange={(e) => setKind(e.target.value as CostKind)}
            >
              {COST_KINDS.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.label}
                </option>
              ))}
            </select>
          </label>
          <label htmlFor={`${id}-a`} className="flex flex-col gap-1">
            {kind === "percent" ? "Percentagem (%)" : "Valor (€)"}
            <input
              id={`${id}-a`}
              className={`${inputCls} h-10`}
              inputMode="decimal"
              aria-label={`Valor do custo de ${name}`}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <label htmlFor={`${id}-m`} className="flex flex-col gap-1">
            A partir de
            <input
              id={`${id}-m`}
              type="month"
              className={`${inputCls} h-10`}
              aria-label={`Mês do custo de ${name}`}
              value={when}
              onChange={(e) => setWhen(e.target.value)}
            />
          </label>
          <label htmlFor={`${id}-n`} className="flex flex-col gap-1">
            Nota (opcional)
            <input
              id={`${id}-n`}
              className={`${inputCls} h-10`}
              maxLength={200}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
        </div>
      ) : (
        <label htmlFor={`${id}-l`} className="flex flex-col gap-1">
          Último mês que conta
          <input
            id={`${id}-l`}
            type="month"
            className={`${inputCls} h-10 w-48`}
            aria-label={`Último mês do custo de ${name}`}
            value={when}
            onChange={(e) => setWhen(e.target.value)}
          />
        </label>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={pending}
          className={mode === "set" ? btnPrimary : btnSecondary}
          onClick={() =>
            run(async () => {
              if (mode === "stop") {
                const r = await stopStaffCost(staffId, `${when}-01`);
                if (r.ok) close();
                return r;
              }
              // A percentagem guarda-se em centésimas: «40» → 4000, como os cêntimos.
              const c = parseEurosToCents(amount.replace("%", "").trim());
              if (c === null || c <= 0)
                return { ok: false, message: "Escreva o valor." };
              if (kind === "percent" && c > MAX_PERCENT_BP)
                return {
                  ok: false,
                  message: "A comissão vai de 0,01 % a 100 %.",
                };
              const r = await setStaffCost({
                staffId,
                kind,
                amountCents: c,
                fromMonth: `${when}-01`,
                note,
              });
              if (r.ok) close();
              return r;
            })
          }
        >
          {mode === "set" ? "Guardar custo" : "Confirmar"}
        </button>
        <button type="button" className="h-10 text-[#5b6b7a]" onClick={close}>
          Cancelar
        </button>
        {mode === "set" && kind === "per_session" ? (
          <span className="text-[#5b6b7a]">
            Conta cada consulta realizada e cada aula dada.
          </span>
        ) : null}
        {mode === "set" && kind === "percent" ? (
          <span className="text-[#5b6b7a]" data-testid="commission-hint">
            Sobre o valor de todas as consultas realizadas, mesmo as que ainda
            estão por pagar. As aulas de Pilates não contam.
          </span>
        ) : null}
      </div>
      <SaveMessage msg={msg} />
    </div>
  );
}

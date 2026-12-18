"use client";

import { useId, useState } from "react";
import { payMonths } from "@/app/(equipa)/aulas/actions";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "@/components/settings/useSave";
import { formatEuros } from "@/lib/money";
import { METHOD_LABEL, type PaymentMethod } from "@/lib/pilates/labels";
import { MONTH_STATUS_LABEL, type MonthStatus } from "@/lib/pilates/months";
import { formatShortMonth } from "@/lib/time/lisbon";

export type PayOption = {
  month: string;
  priceCents: number;
  productName: string;
  status: MonthStatus;
};

const METHODS = Object.keys(METHOD_LABEL) as PaymentMethod[];

/**
 * Pagar vários meses da mensalidade de uma vez: escolhem-se os meses (vêm marcados os
 * em dívida), a forma de pagamento e a data. Fica um pagamento por mês na Caixa.
 */
export function PayMonthsForm({
  clientId,
  clientName,
  options,
  preselected,
  today,
  onClose,
  onDone,
}: {
  clientId: string;
  clientName?: string;
  options: PayOption[];
  preselected: string[];
  today: string;
  onClose?: () => void;
  /** Depois de pagar (a lista de dívidas pode desaparecer): a mensagem passa para quem abriu. */
  onDone?: (message: string) => void;
}) {
  const uid = useId();
  const { msg, pending, run } = useSave();
  const [chosen, setChosen] = useState<Set<string>>(new Set(preselected));
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [paidOn, setPaidOn] = useState(today);
  const [note, setNote] = useState("");
  const [done, setDone] = useState(false);
  const total = options
    .filter((o) => chosen.has(o.month))
    .reduce((s, o) => s + o.priceCents, 0);

  return (
    <form
      aria-label={
        clientName ? `Pagar meses de ${clientName}` : "Pagar mensalidades"
      }
      data-testid="pay-months"
      className="flex flex-col gap-3 rounded-xl bg-[#f6f5f1] p-3 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const r = await payMonths({
            clientId,
            months: [...chosen],
            method,
            paidOn,
            note,
          });
          if (r.ok) {
            setDone(true);
            onDone?.(r.message);
          }
          return r;
        });
      }}
    >
      {!done && (
        <>
          <fieldset className="flex flex-wrap gap-x-4 gap-y-2">
            <legend className="mb-1 font-semibold">Meses a pagar</legend>
            {options.map((o) => (
              <label key={o.month} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="h-4 w-4"
                  checked={chosen.has(o.month)}
                  onChange={(e) =>
                    setChosen((s) => {
                      const n = new Set(s);
                      if (e.target.checked) n.add(o.month);
                      else n.delete(o.month);
                      return n;
                    })
                  }
                />
                <span>
                  <span className="font-semibold">
                    {formatShortMonth(o.month)}
                  </span>{" "}
                  · {formatEuros(o.priceCents)}
                  {o.status === "due" && (
                    <span className="text-[#8a1c1c]">
                      {" "}
                      ({MONTH_STATUS_LABEL.due.toLowerCase()})
                    </span>
                  )}
                </span>
              </label>
            ))}
          </fieldset>
          <div className="flex flex-wrap items-end gap-3">
            <label htmlFor={`${uid}-m`} className="flex flex-col gap-1">
              Como pagou
              <select
                id={`${uid}-m`}
                className={`${inputCls} h-10 bg-white`}
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
              >
                {METHODS.map((m) => (
                  <option key={m} value={m}>
                    {METHOD_LABEL[m]}
                  </option>
                ))}
              </select>
            </label>
            <label htmlFor={`${uid}-d`} className="flex flex-col gap-1">
              Data do pagamento
              <input
                id={`${uid}-d`}
                type="date"
                max={today}
                className={`${inputCls} h-10 bg-white`}
                value={paidOn}
                onChange={(e) => setPaidOn(e.target.value)}
              />
            </label>
            <label
              htmlFor={`${uid}-n`}
              className="flex min-w-[10rem] flex-1 flex-col gap-1"
            >
              Nota (opcional)
              <input
                id={`${uid}-n`}
                maxLength={200}
                className={`${inputCls} h-10 bg-white`}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={pending || chosen.size === 0}
              className={btnPrimary}
            >
              Registar {chosen.size === 1 ? "1 mês" : `${chosen.size} meses`} ·{" "}
              {formatEuros(total)}
            </button>
            {onClose && (
              <button type="button" className={btnSecondary} onClick={onClose}>
                Fechar
              </button>
            )}
            <span className="text-muted">
              Cada mês fica um pagamento na Caixa (podem ir na mesma
              fatura-recibo).
            </span>
          </div>
        </>
      )}
      <SaveMessage msg={msg} testId="pay-months-result" />
    </form>
  );
}

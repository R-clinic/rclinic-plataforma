"use client";

import { useId, useState } from "react";
import { endPlan, savePlan } from "@/app/(equipa)/aulas/actions";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "@/components/settings/useSave";
import { formatEuros } from "@/lib/money";
import {
  needsReason,
  suggestionText,
  type PlanSuggestion,
} from "@/lib/pilates/products";

const euros = (c: number | null) =>
  c === null ? "" : (c / 100).toFixed(2).replace(".", ",");

/**
 * Proposta para a mensalidade depois de mudar os lugares fixos: a receção confirma
 * (por omissão a partir do dia 1 do mês seguinte), pode mudar o preço com motivo,
 * ou deixa ficar como está.
 */
export function PlanSuggestionBox({
  s,
  canManage,
  onClose,
}: {
  s: PlanSuggestion;
  canManage: boolean;
  onClose?: () => void;
}) {
  const uid = useId();
  const { msg, pending, run } = useSave();
  const [from, setFrom] = useState(s.suggestFrom ?? "");
  const [price, setPrice] = useState(euros(s.productPriceCents));
  const [reason, setReason] = useState("");
  const [done, setDone] = useState(false);
  const text = suggestionText(s);
  if (!text) return null;
  const special = needsReason(price, s.productPriceCents);

  return (
    <div
      role="region"
      aria-label="Mensalidade a rever"
      data-testid="plan-suggestion"
      className="flex flex-col gap-3 rounded-xl bg-[#fff4dd] p-4 text-sm text-[#5a3e0c]"
    >
      <p className="font-semibold">{text}</p>
      {!done && canManage && s.productId && s.action !== "end" && (
        <div className="flex flex-wrap items-end gap-3">
          <label htmlFor={`${uid}-f`} className="flex flex-col gap-1">
            A partir de
            <input
              id={`${uid}-f`}
              type="date"
              className={`${inputCls} h-10 bg-white`}
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label htmlFor={`${uid}-p`} className="flex flex-col gap-1">
            Preço por mês (€)
            <input
              id={`${uid}-p`}
              inputMode="decimal"
              className={`${inputCls} h-10 w-28 bg-white`}
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </label>
          {special && (
            <label
              htmlFor={`${uid}-r`}
              className="flex min-w-[12rem] flex-1 flex-col gap-1"
            >
              Motivo do preço especial
              <input
                id={`${uid}-r`}
                className={`${inputCls} h-10 bg-white`}
                maxLength={200}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
          )}
          <button
            type="button"
            disabled={pending}
            className={btnPrimary}
            onClick={() =>
              run(async () => {
                const r = await savePlan({
                  clientId: s.clientId,
                  productId: s.productId!,
                  price,
                  reason: special ? reason : "",
                  startsOn: from,
                });
                if (r.ok) setDone(true);
                return r;
              })
            }
          >
            {s.action === "change" ? "Mudar mensalidade" : "Criar mensalidade"}
          </button>
          <button type="button" className={btnSecondary} onClick={onClose}>
            Manter como está
          </button>
        </div>
      )}
      {!done && canManage && s.action === "end" && s.planId && (
        <div className="flex flex-wrap items-end gap-3">
          <label htmlFor={`${uid}-e`} className="flex flex-col gap-1">
            Último dia
            <input
              id={`${uid}-e`}
              type="date"
              className={`${inputCls} h-10 bg-white`}
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <button
            type="button"
            disabled={pending}
            className={btnPrimary}
            onClick={() =>
              run(async () => {
                const r = await endPlan(s.planId!, from);
                if (r.ok) setDone(true);
                return r;
              })
            }
          >
            Terminar mensalidade
          </button>
          <button type="button" className={btnSecondary} onClick={onClose}>
            Manter como está
          </button>
        </div>
      )}
      {s.planPriceCents !== null && s.action === "change" && !done && (
        <p className="text-xs">
          Agora: {s.planClasses}×/semana · {formatEuros(s.planPriceCents)}. A
          mudança só conta para os meses seguintes; as aulas a mais deste mês
          entram no acerto anual.
        </p>
      )}
      <SaveMessage msg={msg} testId="plan-suggestion-result" />
    </div>
  );
}

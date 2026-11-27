"use client";

import { useState } from "react";
import { registerPayment } from "@/app/(equipa)/aulas/actions";
import {
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "@/components/settings/useSave";
import { formatEuros } from "@/lib/money";
import { METHOD_LABEL, type PaymentMethod } from "@/lib/pilates/labels";

type Row = {
  clientId: string;
  clientName: string;
  included: number;
  scheduled: number;
  extra: number;
  suggestedCents: number;
  paidCents: number;
};

function Pay({ r, year, today }: { r: Row; year: number; today: string }) {
  const { msg, pending, run } = useSave();
  const [amount, setAmount] = useState(
    ((r.suggestedCents - r.paidCents) / 100).toFixed(2).replace(".", ","),
  );
  const [method, setMethod] = useState<PaymentMethod>("cash");
  if (r.suggestedCents <= r.paidCents)
    return <span className="text-muted">—</span>;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <input
          aria-label={`Valor do acerto de ${r.clientName}`}
          inputMode="decimal"
          className={`${inputCls} h-10 w-24`}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <select
          aria-label={`Como pagou ${r.clientName}`}
          className={`${inputCls} h-10`}
          value={method}
          onChange={(e) => setMethod(e.target.value as PaymentMethod)}
        >
          {(Object.keys(METHOD_LABEL) as PaymentMethod[]).map((m) => (
            <option key={m} value={m}>
              {METHOD_LABEL[m]}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={pending}
          className={btnSecondary}
          onClick={() =>
            run(() =>
              registerPayment({
                clientId: r.clientId,
                kind: "pilates_adjustment",
                amount,
                method,
                paidOn: today,
                note: `Acerto ${year}`,
              }),
            )
          }
        >
          Registar
        </button>
      </div>
      <SaveMessage msg={msg} />
    </div>
  );
}

export function AdjustmentTable({
  rows,
  year,
  today,
}: {
  rows: Row[];
  year: number;
  today: string;
}) {
  if (!rows.length)
    return <p className="text-muted">Sem mensalidades neste ano.</p>;
  return (
    <div className="overflow-x-auto rounded-2xl border border-[#e3e7ec] bg-white">
      <table className="w-full min-w-[48rem] text-sm">
        <thead>
          <tr className="text-muted text-left">
            <th className="p-3 font-normal">Cliente</th>
            <th className="p-3 font-normal">Incluídas</th>
            <th className="p-3 font-normal">Teve</th>
            <th className="p-3 font-normal">Diferença</th>
            <th className="p-3 font-normal">Sugestão</th>
            <th className="p-3 font-normal">Já pago</th>
            <th className="p-3 font-normal">Registar pagamento</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={r.clientId}
              className="border-t border-[#eef1f4] align-top"
            >
              <td className="p-3 font-semibold">{r.clientName}</td>
              <td className="p-3">{r.included}</td>
              <td className="p-3">{r.scheduled}</td>
              <td
                className={`p-3 font-semibold ${r.extra > 0 ? "text-[#8a1c1c]" : ""}`}
              >
                {r.extra > 0 ? `+${r.extra}` : r.extra}
              </td>
              <td className="p-3">{formatEuros(r.suggestedCents)}</td>
              <td className="p-3">{formatEuros(r.paidCents)}</td>
              <td className="p-3">
                <Pay r={r} year={year} today={today} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

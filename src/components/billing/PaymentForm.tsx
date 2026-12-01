"use client";

import { useId, useState, useTransition } from "react";
import { registerBillingPayment } from "@/app/(equipa)/caixa/actions";
import { METHOD_LABEL, type PaymentMethod } from "@/lib/pilates/labels";

const input =
  "h-10 rounded-[10px] border-0 bg-[#f6f5f1] shadow-[inset_0_0_0_1px_#e6e2d9] px-2 text-sm outline-none focus:border-[#083050]";

/** Registar um pagamento (marcação, pack ou outro). Fica "Por faturar". */
export function PaymentForm({
  clientId,
  kind,
  appointmentId,
  packId,
  defaultCents,
  label = "Registar pagamento",
  onDone,
}: {
  clientId: string;
  kind: "appointment" | "pack" | "other";
  appointmentId?: string;
  packId?: string;
  defaultCents: number;
  label?: string;
  onDone: (message: string) => void;
}) {
  const uid = useId();
  const [amount, setAmount] = useState(
    defaultCents > 0 ? (defaultCents / 100).toFixed(2).replace(".", ",") : "",
  );
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      aria-label={label}
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const r = await registerBillingPayment({
            clientId,
            kind,
            appointmentId,
            packId,
            amount,
            method,
            note,
          });
          if (r.ok) onDone(r.message);
          else setError(r.message);
        });
      }}
    >
      <label htmlFor={`${uid}-a`} className="flex flex-col gap-1 text-xs">
        <span className="font-semibold">Valor (€)</span>
        <input
          id={`${uid}-a`}
          className={`${input} w-24`}
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </label>
      <label htmlFor={`${uid}-m`} className="flex flex-col gap-1 text-xs">
        <span className="font-semibold">Forma de pagamento</span>
        <select
          id={`${uid}-m`}
          className={input}
          value={method}
          onChange={(e) => setMethod(e.target.value as PaymentMethod)}
        >
          {(Object.keys(METHOD_LABEL) as PaymentMethod[]).map((m) => (
            <option key={m} value={m}>
              {METHOD_LABEL[m]}
            </option>
          ))}
        </select>
      </label>
      {kind === "other" ? (
        <label
          htmlFor={`${uid}-n`}
          className="flex min-w-40 flex-1 flex-col gap-1 text-xs"
        >
          <span className="font-semibold">A que se refere</span>
          <input
            id={`${uid}-n`}
            className={input}
            maxLength={200}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="h-10 rounded-lg bg-[#083050] px-4 text-sm font-semibold text-white disabled:opacity-60"
      >
        {label}
      </button>
      {error ? (
        <p role="alert" className="w-full text-sm text-[#8a1c1c]">
          {error}
        </p>
      ) : null}
    </form>
  );
}

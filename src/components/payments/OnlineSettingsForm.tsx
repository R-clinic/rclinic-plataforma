"use client";

import { useId, useState } from "react";
import { saveOnlineSettings } from "@/app/(equipa)/definicoes/pagamentos-online/actions";
import {
  btnPrimary,
  inputCls,
  SaveMessage,
  useSave,
} from "@/components/settings/useSave";
import { ONLINE_OPTIONS, type OnlineSettingsForm } from "@/lib/payments/rules";

/** Os 7 interruptores de Definições → Pagamentos online. */
export function OnlineSettingsFormView({
  initial,
}: {
  initial: OnlineSettingsForm;
}) {
  const uid = useId();
  const { msg, pending, run } = useSave();
  const [f, setF] = useState(initial);
  const set = <K extends keyof OnlineSettingsForm>(
    k: K,
    v: OnlineSettingsForm[K],
  ) => setF((x) => ({ ...x, [k]: v }));

  return (
    <form
      aria-label="Pagamentos online"
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveOnlineSettings(f));
      }}
    >
      <fieldset className="shadow-card flex flex-col rounded-[22px] bg-white p-5">
        <legend className="mb-2 font-semibold">
          O que os clientes podem pagar online
        </legend>
        {ONLINE_OPTIONS.map((o) => (
          <label
            key={o.id}
            className={`flex items-start gap-3 border-t border-[#f1eee8] py-3 text-sm first-of-type:border-0 ${o.column ? "cursor-pointer" : "opacity-70"}`}
          >
            <input
              type="checkbox"
              role="switch"
              className="mt-1 h-5 w-5 accent-[#083050]"
              disabled={!o.column}
              checked={o.column ? f[o.column] : false}
              onChange={(e) => o.column && set(o.column, e.target.checked)}
              data-testid={`online-${o.id}`}
            />
            <span className="flex-1">
              <span className="font-semibold">{o.label}</span>
              {o.soon ? (
                <span className="ml-2 rounded-full bg-[#f1f4f8] px-2 py-0.5 text-xs font-semibold text-[#083050]">
                  Chega na {o.soon}
                </span>
              ) : null}
              <span className="block text-[#5b6b7a]">{o.description}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <fieldset className="shadow-card grid gap-4 rounded-[22px] bg-white p-5 sm:grid-cols-2">
        <legend className="mb-2 font-semibold">Formas de pagamento</legend>
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="h-5 w-5 accent-[#083050]"
            checked={f.method_mbway}
            onChange={(e) => set("method_mbway", e.target.checked)}
          />
          <span className="font-semibold">MB WAY</span>
        </label>
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="h-5 w-5 accent-[#083050]"
            checked={f.method_reference}
            onChange={(e) => set("method_reference", e.target.checked)}
          />
          <span className="font-semibold">Referência Multibanco</span>
        </label>
        <label htmlFor={`${uid}-ref`} className="flex flex-col gap-1 text-sm">
          <span className="font-semibold">
            A referência Multibanco vale (dias)
          </span>
          <input
            id={`${uid}-ref`}
            inputMode="numeric"
            className={inputCls}
            value={f.reference_days}
            onChange={(e) => set("reference_days", e.target.value)}
          />
        </label>
        <label htmlFor={`${uid}-req`} className="flex flex-col gap-1 text-sm">
          <span className="font-semibold">
            O link do pedido por email vale (dias)
          </span>
          <input
            id={`${uid}-req`}
            inputMode="numeric"
            className={inputCls}
            value={f.request_days}
            onChange={(e) => set("request_days", e.target.value)}
          />
        </label>
        <label htmlFor={`${uid}-hold`} className="flex flex-col gap-1 text-sm">
          <span className="font-semibold">
            Ao marcar online, a hora fica guardada (minutos)
          </span>
          <input
            id={`${uid}-hold`}
            inputMode="numeric"
            className={inputCls}
            value={f.booking_hold_minutes}
            onChange={(e) => set("booking_hold_minutes", e.target.value)}
            data-testid="online-hold-minutes"
          />
          <span className="text-xs text-[#5b6b7a]">
            Só por MB WAY. Se o cliente não pagar neste tempo, a marcação é
            desmarcada e recebe um aviso.
          </span>
        </label>
      </fieldset>

      <SaveMessage msg={msg} testId="online-saved" />
      <button
        type="submit"
        disabled={pending}
        className={`${btnPrimary} self-start`}
      >
        {pending ? "A guardar…" : "Guardar"}
      </button>
    </form>
  );
}

"use client";

import { useState } from "react";
import { savePortalSettings } from "@/app/(equipa)/definicoes/catalog-actions";
import type { PortalSettingsInput } from "@/lib/settings/portal";
import { btnPrimary, inputCls, SaveMessage, useSave } from "./useSave";

export function PortalSettingsForm({
  initial,
}: {
  initial: PortalSettingsInput;
}) {
  const [v, setV] = useState(initial);
  const { msg, pending, run, clear } = useSave();
  const set = <K extends keyof PortalSettingsInput>(
    k: K,
    val: PortalSettingsInput[K],
  ) => {
    clear();
    setV((s) => ({ ...s, [k]: val }));
  };
  const num = (
    k: Exclude<keyof PortalSettingsInput, "isOpen">,
    label: string,
    suffix: string,
  ) => (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-semibold">{label}</span>
      <span className="flex items-center gap-2">
        <input
          inputMode="numeric"
          className={`${inputCls} w-24`}
          value={v[k]}
          onChange={(e) => set(k, e.target.value)}
        />
        {suffix}
      </span>
    </label>
  );

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => savePortalSettings(v));
      }}
    >
      <label className="flex items-start gap-3 rounded-xl border border-[#ece9e2] p-4">
        <input
          type="checkbox"
          className="mt-1 size-5"
          checked={v.isOpen}
          onChange={(e) => set("isOpen", e.target.checked)}
        />
        <span>
          <span className="block font-semibold">Marcações online abertas</span>
          <span className="text-muted text-sm">
            Desligado: ninguém cria ficha nem marca pelo portal (as marcações já
            feitas mantêm-se). Antes de abrir a clientes reais: domínio, emails
            em português e texto final dos dados.
          </span>
        </span>
      </label>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {num("cancelCutoffHours", "Cancelar ou mudar até", "horas antes")}
        {num("minLeadHours", "Marcar com pelo menos", "horas de antecedência")}
        {num("maxDaysAhead", "Marcar até", "dias à frente")}
        {num("maxFutureBookings", "Máximo de marcações futuras", "por cliente")}
      </div>
      <fieldset className="flex flex-col gap-3 rounded-xl border border-[#ece9e2] p-4">
        <legend className="px-1 font-semibold">Faltas</legend>
        <p className="text-muted text-sm">
          A agenda e a ficha avisam quantas vezes o cliente faltou ou desmarcou
          tarde. Pode também deixar de aceitar marcações online de quem falta
          muito: a receção continua a poder marcar.
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {num("noShowMonths", "Contar as faltas dos últimos", "meses")}
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold">
              Deixar de marcar online a partir de
            </span>
            <span className="flex items-center gap-2">
              <input
                inputMode="numeric"
                className={`${inputCls} w-24`}
                value={v.noShowBlock}
                placeholder="—"
                data-testid="no-show-block"
                onChange={(e) => set("noShowBlock", e.target.value)}
              />
              faltas
            </span>
            <span className="text-muted text-xs">
              Vazio = nunca bloqueia (só avisa).
            </span>
          </label>
        </div>
      </fieldset>
      <p className="text-muted text-sm">
        Que serviços aparecem no portal escolhe-se em cada serviço (“Marcação
        online”).
      </p>
      <SaveMessage msg={msg} testId="portal-result" />
      <button
        type="submit"
        disabled={pending}
        className={`${btnPrimary} self-start`}
      >
        Guardar
      </button>
    </form>
  );
}

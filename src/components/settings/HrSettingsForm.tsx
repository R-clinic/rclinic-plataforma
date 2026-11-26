"use client";

import { useState } from "react";
import {
  currentNetworkAction,
  saveHrSettings,
} from "@/app/(equipa)/rh/actions";
import type { HrSettingsInput } from "@/lib/settings/hr";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "./useSave";

export function HrSettingsForm({ initial }: { initial: HrSettingsInput }) {
  const [v, setV] = useState(initial);
  const [note, setNote] = useState<string | null>(null);
  const { msg, pending, run, clear } = useSave();
  const set = <K extends keyof HrSettingsInput>(
    k: K,
    val: HrSettingsInput[K],
  ) => {
    clear();
    setV((s) => ({ ...s, [k]: val }));
  };

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveHrSettings(v));
      }}
    >
      <div
        role="group"
        aria-label="Localização no momento de picar"
        className="flex flex-col gap-3 rounded-2xl border border-[#e3e7ec] bg-white p-5"
      >
        <p className="px-1 font-semibold">Localização no momento de picar</p>
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            className="mt-1 size-5"
            checked={v.requireLocation}
            onChange={(e) => set("requireLocation", e.target.checked)}
          />
          <span>
            Exigir que o aparelho esteja na clínica
            <span className="text-muted block text-sm">
              Guarda-se só “dentro” ou “fora”, nunca a localização. Se o sinal
              for fraco, a pessoa tenta outra vez.
            </span>
          </span>
        </label>
        <div className="flex flex-wrap items-end gap-3 text-sm">
          <label className="flex flex-col gap-1">
            Latitude
            <input
              className={`${inputCls} w-36`}
              value={v.lat}
              onChange={(e) => set("lat", e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1">
            Longitude
            <input
              className={`${inputCls} w-36`}
              value={v.lng}
              onChange={(e) => set("lng", e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1">
            Raio (metros)
            <input
              inputMode="numeric"
              className={`${inputCls} w-24`}
              value={v.radius}
              onChange={(e) => set("radius", e.target.value)}
            />
          </label>
          <button
            type="button"
            className={btnSecondary}
            onClick={() => {
              setNote("A obter a localização…");
              navigator.geolocation?.getCurrentPosition(
                (p) => {
                  set("lat", p.coords.latitude.toFixed(6));
                  set("lng", p.coords.longitude.toFixed(6));
                  setNote(
                    `Localização deste aparelho (precisão ±${Math.round(p.coords.accuracy)} m). Carrega em Guardar.`,
                  );
                },
                () =>
                  setNote(
                    "Não foi possível obter a localização (autoriza no navegador).",
                  ),
                { enableHighAccuracy: true, timeout: 15000 },
              );
            }}
          >
            Usar a localização deste aparelho
          </button>
        </div>
        {note ? <p className="text-muted text-sm">{note}</p> : null}
        <p className="text-muted text-xs">
          Faz isto com o aparelho dentro da clínica.
        </p>
      </div>

      <div
        role="group"
        aria-label="Rede da clínica"
        className="flex flex-col gap-3 rounded-2xl border border-[#e3e7ec] bg-white p-5"
      >
        <p className="px-1 font-semibold">Rede da clínica</p>
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            className="mt-1 size-5"
            checked={v.requireNetwork}
            onChange={(e) => set("requireNetwork", e.target.checked)}
          />
          <span>
            Só aceitar picagens feitas na internet da clínica
            <span className="text-muted block text-sm">
              Se o fornecedor de internet mudar o endereço, junta o novo aqui.
            </span>
          </span>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Endereços da rede (um por linha)
          <textarea
            rows={2}
            className="rounded-xl border border-[#c3ccd5] px-3 py-2 font-mono"
            value={v.ips}
            onChange={(e) => set("ips", e.target.value)}
          />
        </label>
        <button
          type="button"
          className={`${btnSecondary} self-start`}
          onClick={async () => {
            const ip = await currentNetworkAction();
            if (ip)
              set(
                "ips",
                [...new Set([...v.ips.split(/\s+/).filter(Boolean), ip])].join(
                  "\n",
                ),
              );
            setNote(
              ip
                ? `Rede atual (${ip}) acrescentada. Carrega em Guardar.`
                : "Não foi possível ler a rede atual.",
            );
          }}
        >
          Juntar a rede deste aparelho
        </button>
      </div>

      <div
        role="group"
        aria-label="Férias"
        className="flex flex-col gap-3 rounded-2xl border border-[#e3e7ec] bg-white p-5"
      >
        <p className="px-1 font-semibold">Férias</p>
        <label className="flex items-center gap-2 text-sm">
          <input
            inputMode="numeric"
            className={`${inputCls} w-20`}
            value={v.annualLeaveDays}
            onChange={(e) => set("annualLeaveDays", e.target.value)}
          />
          dias úteis por ano (valor de base; pode mudar-se por pessoa)
        </label>
      </div>

      <SaveMessage msg={msg} testId="hr-settings-result" />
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

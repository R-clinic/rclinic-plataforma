"use client";

import { useId, useState } from "react";
import { saveSiteInfo } from "@/app/(equipa)/definicoes/site/actions";
import type { SiteInfoInput } from "@/lib/settings/site";
import { btnPrimary, inputCls, SaveMessage, useSave } from "./useSave";

const FIELDS: {
  k: keyof SiteInfoInput;
  label: string;
  hint?: string;
  long?: boolean;
  wide?: boolean;
  inputMode?: "tel" | "email" | "numeric" | "url";
}[] = [
  { k: "address", label: "Morada", wide: true },
  {
    k: "postalCode",
    label: "Código postal",
    hint: "0000-000",
    inputMode: "numeric",
  },
  { k: "city", label: "Localidade" },
  { k: "phone", label: "Telefone", inputMode: "tel" },
  { k: "email", label: "Email", inputMode: "email" },
  {
    k: "openingHours",
    label: "Horário",
    hint: "Uma linha por dia ou grupo de dias, ex.: Segunda a sexta: 8h–20h",
    long: true,
    wide: true,
  },
  {
    k: "mapsUrl",
    label: "Ligação do Google Maps",
    hint: "No Google Maps: Partilhar → Copiar link",
    inputMode: "url",
    wide: true,
  },
  { k: "companyName", label: "Nome da empresa (como na fatura)", wide: true },
  { k: "nif", label: "NIF da empresa", inputMode: "numeric" },
  { k: "ersNumber", label: "N.º de registo na ERS" },
  {
    k: "pilatesInfo",
    label: "Pilates: horários e preços",
    hint: "Texto livre mostrado na página Pilates (uma linha por plano/turma).",
    long: true,
    wide: true,
  },
];

export function SiteInfoForm({ initial }: { initial: SiteInfoInput }) {
  const [v, setV] = useState(initial);
  const { msg, pending, run, clear } = useSave();
  const id = useId();
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveSiteInfo(v));
      }}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {FIELDS.map((f) => {
          const fid = `${id}-${f.k}`;
          const common = {
            id: fid,
            value: v[f.k],
            onChange: (
              e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
            ) => {
              clear();
              setV((s) => ({ ...s, [f.k]: e.target.value }));
            },
          };
          return (
            <div
              key={f.k}
              className={`flex flex-col gap-1 text-sm ${f.wide ? "sm:col-span-2" : ""}`}
            >
              <label htmlFor={fid} className="font-semibold">
                {f.label}
              </label>
              {f.long ? (
                <textarea
                  {...common}
                  rows={4}
                  className="rounded-xl border-0 bg-[#f6f5f1] p-3 shadow-[inset_0_0_0_1px_#e6e2d9] outline-none focus:border-[#083050] focus:ring-4 focus:ring-[#083050]/20"
                />
              ) : (
                <input
                  {...common}
                  inputMode={f.inputMode}
                  className={inputCls}
                />
              )}
              {f.hint && <span className="text-muted">{f.hint}</span>}
            </div>
          );
        })}
      </div>
      <SaveMessage msg={msg} testId="site-info-result" />
      <button
        type="submit"
        disabled={pending}
        className={`${btnPrimary} self-start`}
      >
        Guardar dados
      </button>
    </form>
  );
}

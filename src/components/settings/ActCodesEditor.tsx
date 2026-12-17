"use client";

import { useId, useState } from "react";
import { saveActCode } from "@/app/(equipa)/definicoes/catalog-actions";
import type { ActCode } from "@/lib/insurance/queries";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "./useSave";

function Row({ item }: { item: ActCode }) {
  const [label, setLabel] = useState(item.label);
  const [active, setActive] = useState(item.isActive);
  const { msg, pending, run, clear } = useSave();
  const dirty = label !== item.label || active !== item.isActive;
  return (
    <li
      aria-label={`Código ${item.code}`}
      className="flex flex-wrap items-center gap-3 py-2 text-sm"
      style={{ opacity: item.isActive ? 1 : 0.7 }}
    >
      <span className="w-16 font-semibold tabular-nums">{item.code}</span>
      <input
        className={`${inputCls} min-w-[12rem] flex-1`}
        aria-label={`Código ${item.code}: descrição`}
        maxLength={120}
        value={label}
        onChange={(e) => {
          clear();
          setLabel(e.target.value);
        }}
      />
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={active}
          onChange={(e) => {
            clear();
            setActive(e.target.checked);
          }}
        />
        Ativo
      </label>
      <button
        type="button"
        className={btnSecondary}
        disabled={pending || !dirty}
        onClick={() =>
          run(() =>
            saveActCode({
              existing: true,
              values: { code: item.code, label, isActive: active },
            }),
          )
        }
      >
        Guardar
      </button>
      {msg ? <SaveMessage msg={msg} /> : null}
    </li>
  );
}

/** Códigos dos atos que vão nas credenciais e nas faturas para o seguro. */
export function ActCodesEditor({ codes }: { codes: ActCode[] }) {
  const [code, setCode] = useState("");
  const [label, setLabel] = useState("");
  const titleId = useId();
  const { msg, pending, run } = useSave();
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3">
      <h3 id={titleId} className="text-lg font-semibold">
        Códigos dos atos
      </h3>
      <p className="text-muted text-sm">
        Os códigos que vêm nas credenciais (ex.: 2273 Ultra-sons). Na fatura
        para o seguro, cada código é uma linha e o valor da sessão divide-se em
        partes iguais pelos códigos da credencial.
      </p>
      <ul className="flex flex-col divide-y divide-[#ece9e2]">
        {codes.map((c) => (
          <Row key={c.code} item={c} />
        ))}
      </ul>
      <form
        className="flex flex-wrap items-end gap-3 rounded-xl bg-[#f6f5f1] p-4 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            const r = await saveActCode({
              values: { code, label, isActive: true },
            });
            if (r.ok) {
              setCode("");
              setLabel("");
            }
            return r;
          });
        }}
      >
        <label className="flex w-28 flex-col gap-1 font-semibold">
          Código
          <input
            className={inputCls}
            maxLength={12}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </label>
        <label className="flex min-w-[12rem] flex-1 flex-col gap-1 font-semibold">
          Descrição
          <input
            className={inputCls}
            maxLength={120}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
        </label>
        <button type="submit" className={btnPrimary} disabled={pending}>
          Acrescentar código
        </button>
        <div className="w-full">
          <SaveMessage msg={msg} testId="act-code-result" />
        </div>
      </form>
    </section>
  );
}

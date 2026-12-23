"use client";

import { useState } from "react";
import { saveInsurer } from "@/app/(equipa)/definicoes/catalog-actions";
import { INSURER_KINDS, type InsurerInput } from "@/lib/insurance/insurance";
import type { Insurer } from "@/lib/insurance/queries";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "./useSave";

const toDraft = (i: Insurer): InsurerInput => ({
  name: i.name,
  kind: i.kind,
  isActive: i.isActive,
  sort: String(i.sort),
  siteVisible: i.siteVisible,
});

function Fields({
  d,
  onChange,
  label,
}: {
  d: InsurerInput;
  onChange: (d: InsurerInput) => void;
  label: string;
}) {
  return (
    <div className="flex flex-wrap items-end gap-3 text-sm">
      <label className="flex min-w-[12rem] flex-1 flex-col gap-1">
        Nome
        <input
          className={inputCls}
          aria-label={`${label}: nome`}
          placeholder="Ex.: Médis"
          maxLength={80}
          value={d.name}
          onChange={(e) => onChange({ ...d, name: e.target.value })}
        />
      </label>
      <label className="flex flex-col gap-1">
        Tipo
        <select
          className={inputCls}
          aria-label={`${label}: tipo`}
          value={d.kind}
          onChange={(e) => onChange({ ...d, kind: e.target.value })}
        >
          {Object.entries(INSURER_KINDS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <label className="flex w-20 flex-col gap-1">
        Ordem
        <input
          className={inputCls}
          inputMode="numeric"
          aria-label={`${label}: ordem`}
          value={d.sort}
          onChange={(e) => onChange({ ...d, sort: e.target.value })}
        />
      </label>
      <label className="flex h-11 items-center gap-2">
        <input
          type="checkbox"
          checked={d.isActive}
          aria-label={`${label}: ativo`}
          onChange={(e) => onChange({ ...d, isActive: e.target.checked })}
        />
        Ativo
      </label>
      <label className="flex h-11 items-center gap-2">
        <input
          type="checkbox"
          checked={d.siteVisible === true}
          aria-label={`${label}: mostrar no site`}
          onChange={(e) => onChange({ ...d, siteVisible: e.target.checked })}
        />
        Mostrar no site
      </label>
    </div>
  );
}

function Row({ insurer }: { insurer: Insurer }) {
  const [d, setD] = useState(toDraft(insurer));
  const { msg, pending, run, clear } = useSave();
  const dirty = JSON.stringify(d) !== JSON.stringify(toDraft(insurer));
  return (
    <li
      aria-label={insurer.name}
      className="flex flex-col gap-2 py-3"
      style={{ opacity: insurer.isActive ? 1 : 0.7 }}
    >
      <Fields
        d={d}
        label={insurer.name}
        onChange={(n) => {
          clear();
          setD(n);
        }}
      />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={btnSecondary}
          disabled={pending || !dirty}
          onClick={() => run(() => saveInsurer({ id: insurer.id, values: d }))}
        >
          Guardar {insurer.name}
        </button>
        {msg ? <SaveMessage msg={msg} /> : null}
      </div>
    </li>
  );
}

export function InsurersEditor({ insurers }: { insurers: Insurer[] }) {
  const empty: InsurerInput = {
    name: "",
    kind: "insurer",
    isActive: true,
    siteVisible: false,
    sort: String(Math.max(0, ...insurers.map((i) => i.sort)) + 1),
  };
  const [nd, setNd] = useState(empty);
  const { msg, pending, run } = useSave();

  return (
    <div className="flex flex-col gap-5">
      <p className="text-muted text-sm">
        Seguros de saúde e subsistemas dos utentes. A clínica não tem convenção:
        o utente paga a sessão e pede o reembolso. Aqui escolhe-se a entidade na
        ficha do cliente (com as credenciais), para aparecer no pedido de
        sessões, na fatura com os códigos e na declaração para reembolso. Uma
        entidade que já não se use desativa-se (não se apaga).
      </p>
      {insurers.length ? (
        <ul className="flex flex-col divide-y divide-[#ece9e2]">
          {insurers.map((i) => (
            <Row key={i.id} insurer={i} />
          ))}
        </ul>
      ) : (
        <p className="text-sm">Ainda não há entidades.</p>
      )}
      <form
        className="flex flex-col gap-3 rounded-xl bg-[#f6f5f1] p-4"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            const r = await saveInsurer({ values: nd });
            if (r.ok) setNd({ ...empty, sort: String(Number(nd.sort) + 1) });
            return r;
          });
        }}
      >
        <span className="font-semibold">Nova entidade</span>
        <Fields d={nd} onChange={setNd} label="Nova entidade" />
        <SaveMessage msg={msg} testId="insurer-result" />
        <button
          type="submit"
          disabled={pending}
          className={`${btnPrimary} self-start`}
        >
          Acrescentar entidade
        </button>
      </form>
    </div>
  );
}

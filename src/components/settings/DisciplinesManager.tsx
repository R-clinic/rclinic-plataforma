"use client";

import { useId, useState } from "react";
import { saveDiscipline } from "@/app/(equipa)/definicoes/catalog-actions";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "./useSave";

export type DisciplineRow = {
  id: string;
  name: string;
  shortLabel: string;
  description: string;
  isActive: boolean;
  /** Ficha clínica reservada: só quem é desta especialidade a vê. */
  restricted: boolean;
};

function Form({
  initial,
  id,
  onDone,
}: {
  initial: DisciplineRow | null;
  id?: string;
  onDone: (msg?: string) => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [label, setLabel] = useState(initial?.shortLabel ?? "");
  const [text, setText] = useState(initial?.description ?? "");
  const [active, setActive] = useState(initial?.isActive ?? true);
  const [restricted, setRestricted] = useState(initial?.restricted ?? false);
  const { msg, pending, run } = useSave();
  const uid = useId();
  return (
    <form
      className="flex flex-col gap-3 rounded-xl border border-[#e3e7ec] bg-white p-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const r = await saveDiscipline({
            id,
            values: { name, shortLabel: label, description: text },
            isActive: active,
            restricted,
          });
          if (r.ok) onDone(r.message);
          return r;
        });
      }}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_10rem]">
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={`${uid}-n`} className="font-semibold">
            Nome da especialidade
          </label>
          <input
            id={`${uid}-n`}
            className={inputCls}
            maxLength={60}
            placeholder="Ex.: Osteopatia"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={`${uid}-l`} className="font-semibold">
            Etiqueta na agenda
          </label>
          <input
            id={`${uid}-l`}
            className={`${inputCls} uppercase`}
            maxLength={6}
            placeholder="OSTEO"
            value={label}
            onChange={(e) => setLabel(e.target.value.toUpperCase())}
          />
        </div>
      </div>
      <div className="flex flex-col gap-1 text-sm">
        <label htmlFor={`${uid}-t`} className="font-semibold">
          Texto no site (opcional)
        </label>
        <textarea
          id={`${uid}-t`}
          rows={2}
          maxLength={300}
          className="rounded-xl border border-[#c3ccd5] bg-white p-3"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-5"
          checked={restricted}
          onChange={(e) => setRestricted(e.target.checked)}
        />
        Ficha clínica reservada (como a Psicologia: só os profissionais desta
        especialidade veem as notas, ou colegas que eles autorizem)
      </label>
      {id ? (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-5"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
          />
          Ativa (desligar esconde-a dos novos serviços e do site)
        </label>
      ) : null}
      <SaveMessage msg={msg} />
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={btnPrimary}>
          {id ? "Guardar" : "Criar especialidade"}
        </button>
        <button type="button" className={btnSecondary} onClick={() => onDone()}>
          Fechar
        </button>
      </div>
    </form>
  );
}

/** Especialidades (Fisioterapia, Pilates…): criar novas e editar as que há. */
export function DisciplinesManager({ rows }: { rows: DisciplineRow[] }) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const done = (msg?: string) => {
    if (msg) setNotice({ ok: true, text: msg });
    setEditing(null);
  };
  return (
    <section aria-labelledby="disc-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="disc-title" className="text-xl font-semibold">
          Especialidades
        </h2>
        {editing !== "new" ? (
          <button
            type="button"
            className={btnSecondary}
            onClick={() => {
              setNotice(null);
              setEditing("new");
            }}
          >
            Nova especialidade
          </button>
        ) : null}
      </div>
      <SaveMessage msg={notice} testId="discipline-result" />
      {editing === "new" ? <Form initial={null} onDone={done} /> : null}
      <ul aria-label="Especialidades" className="flex flex-col gap-2">
        {rows.map((d) =>
          editing === d.id ? (
            <li key={d.id}>
              <Form initial={d} id={d.id} onDone={done} />
            </li>
          ) : (
            <li
              key={d.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e3e7ec] bg-white px-4 py-3"
              style={{ opacity: d.isActive ? 1 : 0.6 }}
            >
              <span className="flex items-center gap-2">
                <span className="rounded-md bg-[#eef1f4] px-2 py-0.5 text-xs font-bold tracking-wide">
                  {d.shortLabel}
                </span>
                <span className="font-semibold">
                  {d.name}
                  {d.isActive ? "" : " (inativa)"}
                  {d.restricted ? " · ficha reservada" : ""}
                </span>
              </span>
              <button
                type="button"
                className="text-sm font-semibold underline"
                onClick={() => {
                  setNotice(null);
                  setEditing(d.id);
                }}
              >
                Editar
              </button>
            </li>
          ),
        )}
      </ul>
    </section>
  );
}

"use client";

import { useId, useState, useTransition } from "react";
import { moveFaq, saveFaq } from "@/app/(equipa)/definicoes/site/actions";
import type { FaqInput } from "@/lib/settings/site";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "./useSave";

type Faq = FaqInput & { id: string };
type Discipline = { id: string; name: string };

function FaqForm({
  initial,
  id,
  disciplines,
  onDone,
}: {
  initial: FaqInput;
  id?: string;
  disciplines: Discipline[];
  onDone: () => void;
}) {
  const [v, setV] = useState(initial);
  const { msg, pending, run, clear } = useSave();
  const uid = useId();
  const set = <K extends keyof FaqInput>(k: K, val: FaqInput[K]) => {
    clear();
    setV((s) => ({ ...s, [k]: val }));
  };
  return (
    <form
      data-testid="faq-form"
      className="flex flex-col gap-3 rounded-xl border border-[#ece9e2] p-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const r = await saveFaq({ id, values: v });
          if (r.ok) onDone();
          return r;
        });
      }}
    >
      <div className="flex flex-col gap-1 text-sm">
        <label htmlFor={`${uid}-q`} className="font-semibold">
          Pergunta
        </label>
        <input
          id={`${uid}-q`}
          className={inputCls}
          value={v.question}
          maxLength={200}
          onChange={(e) => set("question", e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1 text-sm">
        <label htmlFor={`${uid}-a`} className="font-semibold">
          Resposta
        </label>
        <textarea
          id={`${uid}-a`}
          rows={4}
          maxLength={1500}
          className="rounded-xl border-0 bg-[#f6f5f1] p-3 shadow-[inset_0_0_0_1px_#e6e2d9]"
          value={v.answer}
          onChange={(e) => set("answer", e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1 text-sm">
        <label htmlFor={`${uid}-d`} className="font-semibold">
          Onde aparece
        </label>
        <select
          id={`${uid}-d`}
          className={inputCls}
          value={v.disciplineId}
          onChange={(e) => set("disciplineId", e.target.value)}
        >
          <option value="">Página inicial</option>
          {disciplines.map((d) => (
            <option key={d.id} value={d.id}>
              Página de {d.name}
            </option>
          ))}
        </select>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-5"
          checked={v.isActive}
          onChange={(e) => set("isActive", e.target.checked)}
        />
        Mostrar no site
      </label>
      <SaveMessage msg={msg} />
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={btnPrimary}>
          {id ? "Guardar" : "Acrescentar"}
        </button>
        <button type="button" className={btnSecondary} onClick={onDone}>
          Fechar
        </button>
      </div>
    </form>
  );
}

/** Definições → Site: perguntas frequentes (página inicial ou de uma especialidade). */
export function SiteFaqEditor({
  rows,
  disciplines,
}: {
  rows: Faq[];
  disciplines: Discipline[];
}) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [moving, startMove] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const place = (id: string) =>
    disciplines.find((d) => d.id === id)?.name ?? "Página inicial";
  const move = (id: string, dir: -1 | 1) =>
    startMove(async () => {
      const r = await moveFaq({ id, dir });
      setError(r.ok ? null : r.message);
    });
  return (
    <div className="flex flex-col gap-3">
      {rows.length === 0 ? (
        <p className="text-muted text-sm">
          Ainda não há perguntas: a secção não aparece no site.
        </p>
      ) : null}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {rows.map((f, i) =>
          editing === f.id ? (
            <li key={f.id}>
              <FaqForm
                id={f.id}
                initial={{
                  question: f.question,
                  answer: f.answer,
                  disciplineId: f.disciplineId,
                  isActive: f.isActive,
                }}
                disciplines={disciplines}
                onDone={() => setEditing(null)}
              />
            </li>
          ) : (
            <li
              key={f.id}
              data-testid="faq-row"
              className="shadow-card flex flex-wrap items-start gap-3 rounded-xl bg-white p-4"
            >
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex flex-wrap items-center gap-2 font-semibold">
                  {f.question}
                  <span className="rounded-full bg-[#f1f4f8] px-2 py-0.5 text-xs font-normal text-[#083050]">
                    {f.disciplineId ? place(f.disciplineId) : "Página inicial"}
                  </span>
                  {!f.isActive ? (
                    <span className="rounded-full bg-[#f3f0ea] px-2 py-0.5 text-xs font-normal text-[#4a5b6b]">
                      Desligada
                    </span>
                  ) : null}
                </span>
                <span className="text-sm whitespace-pre-line text-[#4a5b6b]">
                  {f.answer}
                </span>
              </div>
              <div className="flex gap-1">
                <button
                  type="button"
                  aria-label={`Subir «${f.question}»`}
                  disabled={moving || i === 0}
                  onClick={() => move(f.id, -1)}
                  className={`${btnSecondary} px-3 disabled:opacity-40`}
                >
                  ↑
                </button>
                <button
                  type="button"
                  aria-label={`Descer «${f.question}»`}
                  disabled={moving || i === rows.length - 1}
                  onClick={() => move(f.id, 1)}
                  className={`${btnSecondary} px-3 disabled:opacity-40`}
                >
                  ↓
                </button>
                <button
                  type="button"
                  className={btnSecondary}
                  onClick={() => setEditing(f.id)}
                >
                  Mudar
                </button>
              </div>
            </li>
          ),
        )}
      </ul>
      {error ? (
        <p role="alert" className="text-sm text-[#8a1c1c]">
          {error}
        </p>
      ) : null}
      {editing === "new" ? (
        <FaqForm
          initial={{
            question: "",
            answer: "",
            disciplineId: "",
            isActive: true,
          }}
          disciplines={disciplines}
          onDone={() => setEditing(null)}
        />
      ) : (
        <div>
          <button
            type="button"
            className={btnSecondary}
            onClick={() => setEditing("new")}
          >
            + Acrescentar pergunta
          </button>
        </div>
      )}
    </div>
  );
}

"use client";

import { useId, useState, useTransition } from "react";
import {
  moveHighlight,
  saveHighlight,
} from "@/app/(equipa)/definicoes/site/actions";
import type { HighlightInput } from "@/lib/settings/site";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "./useSave";

type Highlight = HighlightInput & { id: string };

function HighlightForm({
  initial,
  id,
  onDone,
}: {
  initial: HighlightInput;
  id?: string;
  onDone: () => void;
}) {
  const [v, setV] = useState(initial);
  const { msg, pending, run, clear } = useSave();
  const uid = useId();
  const set = <K extends keyof HighlightInput>(
    k: K,
    val: HighlightInput[K],
  ) => {
    clear();
    setV((s) => ({ ...s, [k]: val }));
  };
  return (
    <form
      data-testid="highlight-form"
      className="flex flex-col gap-3 rounded-xl border border-[#ece9e2] p-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const r = await saveHighlight({ id, values: v });
          if (r.ok) onDone();
          return r;
        });
      }}
    >
      <div className="flex flex-col gap-1 text-sm">
        <label htmlFor={`${uid}-t`} className="font-semibold">
          Título
        </label>
        <input
          id={`${uid}-t`}
          className={inputCls}
          value={v.title}
          maxLength={80}
          onChange={(e) => set("title", e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1 text-sm">
        <label htmlFor={`${uid}-b`} className="font-semibold">
          Texto
        </label>
        <textarea
          id={`${uid}-b`}
          rows={3}
          maxLength={500}
          className="rounded-xl border-0 bg-[#f6f5f1] p-3 shadow-[inset_0_0_0_1px_#e6e2d9]"
          value={v.body}
          onChange={(e) => set("body", e.target.value)}
        />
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

/** Definições → Site: os pontos de «O que nos distingue» (página inicial). */
export function SiteHighlightsEditor({ rows }: { rows: Highlight[] }) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [moving, startMove] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const move = (id: string, dir: -1 | 1) =>
    startMove(async () => {
      const r = await moveHighlight({ id, dir });
      setError(r.ok ? null : r.message);
    });
  return (
    <div className="flex flex-col gap-3">
      {rows.length === 0 ? (
        <p className="text-muted text-sm">
          Ainda não há pontos: a secção não aparece no site.
        </p>
      ) : null}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {rows.map((h, i) =>
          editing === h.id ? (
            <li key={h.id}>
              <HighlightForm
                id={h.id}
                initial={{ title: h.title, body: h.body, isActive: h.isActive }}
                onDone={() => setEditing(null)}
              />
            </li>
          ) : (
            <li
              key={h.id}
              data-testid="highlight-row"
              className="shadow-card flex flex-wrap items-start gap-3 rounded-xl bg-white p-4"
            >
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex flex-wrap items-center gap-2 font-semibold">
                  {h.title}
                  {!h.isActive ? (
                    <span className="rounded-full bg-[#f3f0ea] px-2 py-0.5 text-xs text-[#4a5b6b]">
                      Desligado
                    </span>
                  ) : null}
                </span>
                <span className="text-sm text-[#4a5b6b]">{h.body}</span>
              </div>
              <div className="flex gap-1">
                <button
                  type="button"
                  aria-label={`Subir «${h.title}»`}
                  disabled={moving || i === 0}
                  onClick={() => move(h.id, -1)}
                  className={`${btnSecondary} px-3 disabled:opacity-40`}
                >
                  ↑
                </button>
                <button
                  type="button"
                  aria-label={`Descer «${h.title}»`}
                  disabled={moving || i === rows.length - 1}
                  onClick={() => move(h.id, 1)}
                  className={`${btnSecondary} px-3 disabled:opacity-40`}
                >
                  ↓
                </button>
                <button
                  type="button"
                  className={btnSecondary}
                  onClick={() => setEditing(h.id)}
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
        <HighlightForm
          initial={{ title: "", body: "", isActive: true }}
          onDone={() => setEditing(null)}
        />
      ) : (
        <div>
          <button
            type="button"
            className={btnSecondary}
            onClick={() => setEditing("new")}
          >
            + Acrescentar ponto
          </button>
        </div>
      )}
    </div>
  );
}

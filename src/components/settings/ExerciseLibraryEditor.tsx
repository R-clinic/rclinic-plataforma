"use client";

import { useState } from "react";
import { saveLibraryExercise } from "@/app/(equipa)/definicoes/catalog-actions";
import type { LibraryExercise } from "@/lib/clinical/types";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "./useSave";

function Editor({
  initial,
  onDone,
}: {
  initial: LibraryExercise | null;
  onDone: (m?: string) => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [instructions, setInstructions] = useState(initial?.instructions ?? "");
  const [video, setVideo] = useState(initial?.videoUrl ?? "");
  const [active, setActive] = useState(initial?.isActive ?? true);
  const { msg, pending, run } = useSave();
  return (
    <form
      aria-label={initial ? `Editar ${initial.name}` : "Novo exercício"}
      className="flex flex-col gap-3 rounded-2xl border border-[#083050]/30 bg-white p-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const r = await saveLibraryExercise({
            id: initial?.id,
            name,
            instructions,
            videoUrl: video,
            isActive: active,
          });
          if (r.ok) onDone(r.message);
          return r;
        });
      }}
    >
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Nome
        <input
          className={inputCls}
          maxLength={120}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Como fazer
        <textarea
          rows={3}
          maxLength={3000}
          className="rounded-xl border-0 bg-[#f6f5f1] p-3 font-normal shadow-[inset_0_0_0_1px_#e6e2d9]"
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Vídeo (endereço https, opcional)
        <input
          className={inputCls}
          maxLength={500}
          value={video}
          onChange={(e) => setVideo(e.target.value)}
        />
      </label>
      {initial ? (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-5"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
          />
          Ativo (desligar esconde-o ao fazer planos; os planos já feitos não
          mudam)
        </label>
      ) : null}
      <SaveMessage msg={msg} />
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={btnPrimary}>
          {initial ? "Guardar" : "Criar exercício"}
        </button>
        <button type="button" className={btnSecondary} onClick={() => onDone()}>
          Fechar
        </button>
      </div>
    </form>
  );
}

/** Biblioteca de exercícios (usada nos planos dos utentes). */
export function ExerciseLibraryEditor({ rows }: { rows: LibraryExercise[] }) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const done = (m?: string) => {
    if (m) setNotice({ ok: true, text: m });
    setEditing(null);
  };
  return (
    <section aria-labelledby="lib-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="lib-title" className="text-xl font-semibold">
          Biblioteca de exercícios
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
            Novo exercício
          </button>
        ) : null}
      </div>
      <p className="text-muted text-sm">
        Os exercícios aparecem ao fazer um plano na ficha clínica. Mudar aqui
        não altera os planos já entregues.
      </p>
      <SaveMessage msg={notice} testId="library-result" />
      {editing === "new" ? <Editor initial={null} onDone={done} /> : null}
      <ul aria-label="Exercícios" className="flex flex-col gap-2">
        {rows.map((x) =>
          editing === x.id ? (
            <li key={x.id}>
              <Editor initial={x} onDone={done} />
            </li>
          ) : (
            <li
              key={x.id}
              className="shadow-card flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-white px-4 py-3"
              style={{ opacity: x.isActive ? 1 : 0.6 }}
            >
              <span className="min-w-0 flex-[1_1_200px]">
                <span className="block font-semibold">{x.name}</span>
                <span className="text-muted block truncate text-sm">
                  {x.instructions ?? ""}
                  {x.isActive ? "" : " · desligado"}
                </span>
              </span>
              <button
                type="button"
                className={btnSecondary}
                aria-label={`Editar ${x.name}`}
                onClick={() => {
                  setNotice(null);
                  setEditing(x.id);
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

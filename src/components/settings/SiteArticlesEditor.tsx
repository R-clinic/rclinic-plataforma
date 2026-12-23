"use client";

import { useId, useState } from "react";
import { saveArticle } from "@/app/(equipa)/definicoes/site/actions";
import { articlePath, type ArticleInput } from "@/lib/site/articles";
import { formatDateKey } from "@/lib/time/format";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "./useSave";

type Article = ArticleInput & { id: string; slug: string };
type Discipline = { id: string; name: string };

const area =
  "rounded-xl border-0 bg-[#f6f5f1] p-3 shadow-[inset_0_0_0_1px_#e6e2d9]";

function ArticleForm({
  initial,
  id,
  disciplines,
  onDone,
}: {
  initial: ArticleInput;
  id?: string;
  disciplines: Discipline[];
  onDone: () => void;
}) {
  const [v, setV] = useState(initial);
  const { msg, pending, run, clear } = useSave();
  const uid = useId();
  const set = <K extends keyof ArticleInput>(k: K, val: ArticleInput[K]) => {
    clear();
    setV((s) => ({ ...s, [k]: val }));
  };
  return (
    <form
      data-testid="article-form"
      className="flex flex-col gap-3 rounded-xl border border-[#ece9e2] p-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const r = await saveArticle({ id, values: v });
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
          maxLength={120}
          onChange={(e) => set("title", e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1 text-sm">
        <label htmlFor={`${uid}-s`} className="font-semibold">
          Resumo (aparece na lista e no Google)
        </label>
        <textarea
          id={`${uid}-s`}
          rows={2}
          maxLength={300}
          className={area}
          value={v.summary}
          onChange={(e) => set("summary", e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1 text-sm">
        <label htmlFor={`${uid}-b`} className="font-semibold">
          Texto
        </label>
        <textarea
          id={`${uid}-b`}
          rows={12}
          maxLength={12000}
          className={area}
          value={v.body}
          onChange={(e) => set("body", e.target.value)}
        />
        <span className="text-xs text-[#5b6b7a]">
          Linha em branco = novo parágrafo · «## » no início = subtítulo · «- »
          = ponto de lista. Só informação geral e factual, sem promessas de
          resultados.
        </span>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={`${uid}-d`} className="font-semibold">
            Especialidade
          </label>
          <select
            id={`${uid}-d`}
            className={inputCls}
            value={v.disciplineId}
            onChange={(e) => set("disciplineId", e.target.value)}
          >
            <option value="">Geral</option>
            {disciplines.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} (também na página dela)
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={`${uid}-p`} className="font-semibold">
            Publicar a partir de
          </label>
          <input
            id={`${uid}-p`}
            type="date"
            className={inputCls}
            value={v.publishedOn}
            onChange={(e) => set("publishedOn", e.target.value)}
          />
        </div>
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
          {id ? "Guardar" : "Publicar"}
        </button>
        <button type="button" className={btnSecondary} onClick={onDone}>
          Fechar
        </button>
      </div>
    </form>
  );
}

/** Definições → Site: «Conselhos e novidades» (artigos curtos da equipa). */
export function SiteArticlesEditor({
  rows,
  disciplines,
  today,
  siteBase,
}: {
  rows: Article[];
  disciplines: Discipline[];
  /** Hoje em Lisboa (AAAA-MM-DD): dia de publicação por omissão. */
  today: string;
  /** Endereço do site ("" = mesmo endereço). */
  siteBase: string;
}) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const place = (id: string) =>
    disciplines.find((d) => d.id === id)?.name ?? "Geral";
  return (
    <div className="flex flex-col gap-3">
      {rows.length === 0 ? (
        <p className="text-muted text-sm">
          Ainda não há artigos: a secção não aparece no site.
        </p>
      ) : null}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {rows.map((a) =>
          editing === a.id ? (
            <li key={a.id}>
              <ArticleForm
                id={a.id}
                initial={a}
                disciplines={disciplines}
                onDone={() => setEditing(null)}
              />
            </li>
          ) : (
            <li
              key={a.id}
              data-testid="article-row"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#f6f5f1] px-4 py-3"
            >
              <div className="min-w-0">
                <p className="font-semibold">{a.title}</p>
                <p className="text-sm text-[#5b6b7a]">
                  {place(a.disciplineId)} · {formatDateKey(a.publishedOn)}
                  {a.publishedOn > today ? " (agendado)" : ""}
                  {a.isActive ? "" : " · escondido"}
                </p>
              </div>
              <div className="flex gap-2">
                {a.isActive && a.publishedOn <= today ? (
                  <a
                    href={`${siteBase}${articlePath(a.slug)}`}
                    target="_blank"
                    rel="noreferrer"
                    className={btnSecondary}
                  >
                    Ver no site
                  </a>
                ) : null}
                <button
                  type="button"
                  className={btnSecondary}
                  onClick={() => setEditing(a.id)}
                >
                  Mudar
                </button>
              </div>
            </li>
          ),
        )}
      </ul>
      {editing === "new" ? (
        <ArticleForm
          initial={{
            title: "",
            summary: "",
            body: "",
            disciplineId: "",
            publishedOn: today,
            isActive: true,
          }}
          disciplines={disciplines}
          onDone={() => setEditing(null)}
        />
      ) : (
        <button
          type="button"
          className={`${btnSecondary} self-start`}
          onClick={() => setEditing("new")}
        >
          + Novo artigo
        </button>
      )}
    </div>
  );
}

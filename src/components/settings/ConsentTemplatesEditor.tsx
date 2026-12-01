"use client";

import { useState } from "react";
import { saveConsentTemplate } from "@/app/(equipa)/definicoes/catalog-actions";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "./useSave";

export type ConsentTemplateRow = {
  id: string;
  name: string;
  body: string;
  version: number;
  isActive: boolean;
};

function Editor({
  initial,
  onDone,
}: {
  initial: ConsentTemplateRow | null;
  onDone: (m?: string) => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [body, setBody] = useState(initial?.body ?? "");
  const [active, setActive] = useState(initial?.isActive ?? true);
  const { msg, pending, run } = useSave();
  return (
    <form
      aria-label={initial ? `Editar ${initial.name}` : "Novo texto"}
      className="flex flex-col gap-3 rounded-2xl border border-[#083050]/30 bg-white p-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const r = await saveConsentTemplate({
            id: initial?.id,
            name,
            body,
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
        Texto
        <textarea
          rows={12}
          maxLength={20000}
          className="rounded-xl border-0 bg-[#f6f5f1] p-3 font-normal shadow-[inset_0_0_0_1px_#e6e2d9]"
          value={body}
          onChange={(e) => setBody(e.target.value)}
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
          Ativo (desligar deixa de o mostrar para assinar)
        </label>
      ) : null}
      <p className="text-muted text-xs">
        Mudar o nome ou o texto cria uma nova versão. Os consentimentos já
        assinados guardam o texto da versão que foi assinada.
      </p>
      <SaveMessage msg={msg} />
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={btnPrimary}>
          {initial ? "Guardar" : "Criar texto"}
        </button>
        <button type="button" className={btnSecondary} onClick={() => onDone()}>
          Fechar
        </button>
      </div>
    </form>
  );
}

/** Textos de consentimento informado (com versão). */
export function ConsentTemplatesEditor({
  rows,
}: {
  rows: ConsentTemplateRow[];
}) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const done = (m?: string) => {
    if (m) setNotice({ ok: true, text: m });
    setEditing(null);
  };
  return (
    <section aria-labelledby="ct-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="ct-title" className="text-xl font-semibold">
          Textos de consentimento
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
            Novo texto
          </button>
        ) : null}
      </div>
      <p className="rounded-xl bg-[#fff4dd] p-3 text-sm text-[#5c3a00]">
        Os textos têm de ser validados pelo jurista antes de serem usados com
        utentes reais (dúvida legal n.º 10). O texto que vem de origem é só um
        exemplo.
      </p>
      <SaveMessage msg={notice} testId="consent-template-result" />
      {editing === "new" ? <Editor initial={null} onDone={done} /> : null}
      <ul aria-label="Textos de consentimento" className="flex flex-col gap-2">
        {rows.map((t) =>
          editing === t.id ? (
            <li key={t.id}>
              <Editor initial={t} onDone={done} />
            </li>
          ) : (
            <li
              key={t.id}
              className="shadow-card flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-white px-4 py-3"
              style={{ opacity: t.isActive ? 1 : 0.6 }}
            >
              <span className="min-w-0 flex-[1_1_200px]">
                <span className="block font-semibold">{t.name}</span>
                <span className="text-muted block text-sm">
                  Versão {t.version}
                  {t.isActive ? "" : " · desligado"}
                </span>
              </span>
              <button
                type="button"
                className={btnSecondary}
                aria-label={`Editar ${t.name}`}
                onClick={() => {
                  setNotice(null);
                  setEditing(t.id);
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

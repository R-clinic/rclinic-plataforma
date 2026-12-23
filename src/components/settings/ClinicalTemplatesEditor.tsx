"use client";

import { useId, useState } from "react";
import { saveClinicalTemplate } from "@/app/(equipa)/definicoes/catalog-actions";
import { fieldId } from "@/lib/clinical/forms";
import {
  TEMPLATE_KIND_LABEL,
  FIELD_TYPE_LABEL,
  type EntryKind,
  type FieldType,
  type Template,
  type TemplateField,
} from "@/lib/clinical/types";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "./useSave";

const KINDS: EntryKind[] = ["anamnesis", "assessment", "reassessment"];

function Editor({
  initial,
  disciplines,
  onDone,
}: {
  initial: Template | null;
  disciplines: { id: string; name: string }[];
  onDone: (m?: string) => void;
}) {
  const uid = useId();
  const [discipline, setDiscipline] = useState(
    initial?.disciplineId ?? disciplines[0]?.id ?? "",
  );
  const [kind, setKind] = useState<EntryKind>(initial?.kind ?? "anamnesis");
  const [name, setName] = useState(initial?.name ?? "");
  const [active, setActive] = useState(initial?.isActive ?? true);
  const [forPortal, setForPortal] = useState(initial?.forPortal ?? false);
  const [fields, setFields] = useState<
    (TemplateField & { optionsText?: string })[]
  >(
    (initial?.fields ?? []).map((f) => ({
      ...f,
      optionsText: (f.options ?? []).join("; "),
    })),
  );
  const [newLabel, setNewLabel] = useState("");
  const { msg, pending, run } = useSave();

  const update = (
    i: number,
    patch: Partial<TemplateField & { optionsText: string }>,
  ) => setFields((fs) => fs.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  const move = (i: number, d: -1 | 1) =>
    setFields((fs) => {
      const j = i + d;
      if (j < 0 || j >= fs.length) return fs;
      const next = [...fs];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  return (
    <form
      aria-label={initial ? `Editar ${initial.name}` : "Novo modelo"}
      className="flex flex-col gap-4 rounded-2xl border border-[#083050]/30 bg-white p-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const r = await saveClinicalTemplate({
            id: initial?.id,
            disciplineId: discipline,
            kind,
            name,
            isActive: active,
            forPortal,
            fields: fields.map((f) => ({
              id: f.id,
              label: f.label,
              type: f.type,
              unit: f.unit,
              carry: kind === "anamnesis" && f.carry ? true : undefined,
              highlight: f.highlight ? true : undefined,
              options: (f.optionsText ?? "")
                .split(";")
                .map((o) => o.trim())
                .filter(Boolean),
            })),
          });
          if (r.ok) onDone(r.message);
          return r;
        });
      }}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Especialidade
          <select
            className={inputCls}
            value={discipline}
            disabled={Boolean(initial)}
            onChange={(e) => setDiscipline(e.target.value)}
          >
            {disciplines.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Para
          <select
            className={inputCls}
            value={kind}
            disabled={Boolean(initial)}
            onChange={(e) => setKind(e.target.value as EntryKind)}
          >
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {TEMPLATE_KIND_LABEL[k as "anamnesis"]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Nome do modelo
          <input
            className={inputCls}
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
      </div>

      <ol aria-label="Perguntas" className="flex flex-col gap-2">
        {fields.map((f, i) => (
          <li
            key={f.id}
            className="flex flex-col gap-2 rounded-xl bg-[#f6f5f1] p-3 text-sm"
          >
            <div className="flex flex-wrap items-end gap-2">
              <span className="w-6 font-semibold">{i + 1}.</span>
              <label className="flex min-w-[14rem] flex-1 flex-col gap-1">
                <span className="text-xs font-semibold">Pergunta</span>
                <input
                  className={inputCls}
                  maxLength={200}
                  value={f.label}
                  onChange={(e) => update(i, { label: e.target.value })}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold">Resposta</span>
                <select
                  className={inputCls}
                  value={f.type}
                  onChange={(e) =>
                    update(i, { type: e.target.value as FieldType })
                  }
                >
                  {(Object.keys(FIELD_TYPE_LABEL) as FieldType[]).map((t) => (
                    <option key={t} value={t}>
                      {FIELD_TYPE_LABEL[t]}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className={btnSecondary}
                aria-label={`Subir pergunta ${i + 1}`}
                onClick={() => move(i, -1)}
              >
                ↑
              </button>
              <button
                type="button"
                className={btnSecondary}
                aria-label={`Descer pergunta ${i + 1}`}
                onClick={() => move(i, 1)}
              >
                ↓
              </button>
              <button
                type="button"
                className={btnSecondary}
                aria-label={`Tirar pergunta ${i + 1}`}
                onClick={() => setFields((fs) => fs.filter((_, j) => j !== i))}
              >
                Tirar
              </button>
            </div>
            {f.type === "choice" || f.type === "multi" ? (
              <label className="flex flex-col gap-1 pl-8">
                <span className="text-xs font-semibold">
                  Opções (separadas por ponto e vírgula)
                </span>
                <input
                  className={inputCls}
                  value={f.optionsText ?? ""}
                  placeholder="Ex.: Traumático; Insidioso; Outro"
                  onChange={(e) => update(i, { optionsText: e.target.value })}
                />
              </label>
            ) : f.type === "number" ? (
              <label className="flex flex-col gap-1 pl-8">
                <span className="text-xs font-semibold">
                  Unidade (opcional)
                </span>
                <input
                  className={`${inputCls} max-w-48`}
                  maxLength={12}
                  value={f.unit ?? ""}
                  placeholder="Ex.: graus, kg, pontos"
                  onChange={(e) => update(i, { unit: e.target.value })}
                />
              </label>
            ) : null}
            <label className="flex items-center gap-2 pl-8 text-xs">
              <input
                type="checkbox"
                className="size-4"
                checked={Boolean(f.highlight)}
                onChange={(e) => update(i, { highlight: e.target.checked })}
              />
              Em destaque (caixa dourada)
            </label>
            {kind === "anamnesis" ? (
              <label className="flex items-center gap-2 pl-8 text-xs">
                <input
                  type="checkbox"
                  className="size-4"
                  checked={Boolean(f.carry)}
                  onChange={(e) => update(i, { carry: e.target.checked })}
                />
                Trazer da anamnese anterior (ex.: antecedentes, medicação), para
                confirmar
              </label>
            ) : null}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-[14rem] flex-1 flex-col gap-1 text-sm font-semibold">
          Nova pergunta
          <input
            id={`${uid}-new`}
            className={inputCls}
            maxLength={200}
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
          />
        </label>
        <button
          type="button"
          className={btnSecondary}
          disabled={!newLabel.trim()}
          onClick={() => {
            setFields((fs) => [
              ...fs,
              {
                id: fieldId(
                  newLabel,
                  fs.map((f) => f.id),
                ),
                label: newLabel.trim(),
                type: "textarea",
              },
            ]);
            setNewLabel("");
          }}
        >
          Acrescentar pergunta
        </button>
      </div>
      {kind === "anamnesis" ? (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-5"
            checked={forPortal}
            onChange={(e) => setForPortal(e.target.checked)}
          />
          Questionário para o utente preencher no portal antes da consulta
          (perguntas em linguagem simples)
        </label>
      ) : null}
      {initial ? (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-5"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
          />
          Ativo (desligar esconde-o ao escrever; os registos antigos não mudam)
        </label>
      ) : null}
      <p className="text-muted text-xs">
        Mudar um modelo não altera os registos já escritos: cada registo guarda
        as perguntas tal como estavam.
      </p>
      <SaveMessage msg={msg} />
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={btnPrimary}>
          {initial ? "Guardar modelo" : "Criar modelo"}
        </button>
        <button type="button" className={btnSecondary} onClick={() => onDone()}>
          Fechar
        </button>
      </div>
    </form>
  );
}

/** Modelos de perguntas da ficha clínica (anamnese, avaliação, reavaliação). */
export function ClinicalTemplatesEditor({
  templates,
  disciplines,
}: {
  templates: Template[];
  disciplines: { id: string; name: string }[];
}) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const done = (m?: string) => {
    if (m) setNotice({ ok: true, text: m });
    setEditing(null);
  };
  const name = (id: string) => disciplines.find((d) => d.id === id)?.name ?? id;
  return (
    <section aria-labelledby="tpl-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="tpl-title" className="text-xl font-semibold">
          Modelos da ficha clínica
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
            Novo modelo
          </button>
        ) : null}
      </div>
      <p className="text-muted text-sm">
        As perguntas que aparecem ao escrever uma anamnese, avaliação ou
        reavaliação. Os modelos que vêm de origem são uma proposta: ajusta-os
        aos que usas no Zappy.
      </p>
      <SaveMessage msg={notice} testId="template-result" />
      {editing === "new" ? (
        <Editor initial={null} disciplines={disciplines} onDone={done} />
      ) : null}
      <ul aria-label="Modelos" className="flex flex-col gap-2">
        {templates.map((t) =>
          editing === t.id ? (
            <li key={t.id}>
              <Editor initial={t} disciplines={disciplines} onDone={done} />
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
                  {name(t.disciplineId)} ·{" "}
                  {TEMPLATE_KIND_LABEL[t.kind as "anamnesis"] ?? t.kind} ·{" "}
                  {t.fields.length} perguntas
                  {t.forPortal ? " · no portal" : ""}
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

"use client";

import { btnPrimary, btnSmall } from "./styles";
import { formatDateTime } from "@/lib/time/format";
import { useState } from "react";
import { addAddendum } from "@/app/(equipa)/clientes/[id]/clinica/actions";
import { answerText } from "@/lib/clinical/forms";
import {
  ENTRY_KIND_LABEL,
  PROGNOSIS_LABEL,
  type ClinicalSections,
  type ClinicalEntry,
} from "@/lib/clinical/types";
import { BodyMap } from "./BodyMap";
import { useAct, Msg } from "./RecordUi";

function Answers({
  title,
  fields,
  answers,
}: {
  title: string;
  fields: ClinicalEntry["data"]["fields"];
  answers: Record<string, import("@/lib/clinical/types").Answer>;
}) {
  const shown = (fields ?? []).filter((f) => answers[f.id] !== undefined);
  if (!shown.length) return null;
  return (
    <div className="flex flex-col gap-1">
      <p className="font-semibold">{title}</p>
      <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {shown.map((f) => (
          <div
            key={f.id}
            className={
              f.highlight
                ? "rounded-lg bg-[#fbf6ec] p-2 shadow-[inset_3px_0_0_#c89d56] sm:col-span-2"
                : undefined
            }
          >
            <dt className="text-muted text-xs">{f.label}</dt>
            <dd className="whitespace-pre-wrap">
              {answerText(answers[f.id], f.unit)}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Diagnóstico, objetivos, plano e prognóstico de um registo. */
function SectionsView({ s }: { s: ClinicalSections }) {
  const rows: [string, string | undefined][] = [
    ["Diagnóstico primário", s.diagnosis_primary],
    ["Diagnósticos secundários", s.diagnosis_secondary],
    ["Objetivos a curto prazo", s.goals_short],
    ["Objetivos a longo prazo", s.goals_long],
    ["Plano de intervenção", s.plan],
    [
      "Frequência e sessões previstas",
      [s.plan_frequency, s.plan_sessions ? `${s.plan_sessions} sessões` : ""]
        .filter(Boolean)
        .join(" · ") || undefined,
    ],
    [
      "Prognóstico",
      [s.prognosis ? PROGNOSIS_LABEL[s.prognosis] : "", s.prognosis_notes]
        .filter(Boolean)
        .join(" — ") || undefined,
    ],
  ];
  return (
    <dl
      aria-label="Diagnóstico e plano"
      className="grid grid-cols-1 gap-2 rounded-xl bg-[#f6f5f1] p-3 sm:grid-cols-2"
    >
      {rows
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <div key={k}>
            <dt className="text-muted text-xs">{k}</dt>
            <dd className="whitespace-pre-wrap">{v}</dd>
          </div>
        ))}
    </dl>
  );
}

/** No acompanhamento: diagnóstico e plano atuais, e as mudanças do diagnóstico. */

export function EntryCard({
  entry,
  disciplineName,
  episodeTitle,
  canAddendum,
  onEdit,
  defaultOpen = false,
}: {
  entry: ClinicalEntry;
  disciplineName: string;
  episodeTitle?: string;
  canAddendum: boolean;
  onEdit: () => void;
  /** O registo mais recente abre já; os outros mostram só uma linha. */
  defaultOpen?: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const { msg, pending, run } = useAct();
  const answers = entry.data.answers ?? {};
  const fields = (entry.data.fields ?? []).filter(
    (f) => answers[f.id] !== undefined,
  );
  return (
    <li
      className="text-sm shadow-[inset_0_1px_0_#f3f0ea] first:shadow-none"
      aria-label={`${ENTRY_KIND_LABEL[entry.kind]} de ${formatDateTime(new Date(entry.created_at))}`}
    >
      <details open={defaultOpen} className="group">
        <summary className="grid cursor-pointer list-none grid-cols-[64px_minmax(0,1fr)_auto] items-baseline gap-3 py-3 [&::-webkit-details-marker]:hidden">
          <span className="text-right text-xs font-bold text-[#4a5b6b] uppercase">
            {shortDay(entry.created_at)}
          </span>
          <span className="min-w-0 truncate">
            <strong
              className={entry.kind === "assessment" ? "text-[#083050]" : ""}
            >
              {ENTRY_KIND_LABEL[entry.kind]}
            </strong>
            <span className="text-[#5b6b7a]">
              {entryLine(entry) ? ` · ${entryLine(entry)}` : ""}
            </span>
          </span>
          <span className="text-xs whitespace-nowrap text-[#5b6b7a]">
            {entry.author}{" "}
            <span
              aria-hidden="true"
              className="inline-block transition-transform group-open:rotate-180"
            >
              ▾
            </span>
          </span>
        </summary>
        <div className="mb-3 ml-0 flex flex-col gap-2 rounded-2xl bg-[#fbfaf7] p-4 shadow-[inset_0_0_0_1px_#f0ede6] sm:ml-[76px]">
          <span className="text-muted text-xs">
            {formatDateTime(new Date(entry.created_at))}
            {entry.template_name ? ` · ${entry.template_name}` : ""} ·{" "}
            {disciplineName}
            {episodeTitle ? ` · ${episodeTitle}` : ""}
            {entry.appointment_at
              ? ` · marcação de ${formatDateTime(new Date(entry.appointment_at))}`
              : ""}
            {entry.updated_at !== entry.created_at ? " · corrigido" : ""}
          </span>
          {entry.data.anamnesis ? (
            <Answers
              title={`Anamnese${entry.data.anamnesis.template_name ? ` · ${entry.data.anamnesis.template_name}` : ""}`}
              fields={entry.data.anamnesis.fields}
              answers={entry.data.anamnesis.answers}
            />
          ) : null}
          {fields.length && entry.kind === "assessment" ? (
            <p className="font-semibold">
              {entry.template_name?.startsWith("Mais detalhes")
                ? "Mais detalhes"
                : "Exame / avaliação"}
            </p>
          ) : null}
          {fields.length ? (
            <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {fields.map((f) => (
                <div
                  key={f.id}
                  className={
                    f.highlight
                      ? "rounded-lg bg-[#fbf6ec] p-2 shadow-[inset_3px_0_0_#c89d56] sm:col-span-2"
                      : undefined
                  }
                >
                  <dt className="text-muted text-xs">{f.label}</dt>
                  <dd className="whitespace-pre-wrap">
                    {answerText(answers[f.id], f.unit)}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
          {entry.data.clinical ? (
            <SectionsView s={entry.data.clinical} />
          ) : null}
          {entry.body ? (
            <p className="whitespace-pre-wrap">{entry.body}</p>
          ) : null}
          {entry.pain_vas !== null ? (
            <p data-testid="entry-vas">
              <strong>Dor (EVA):</strong> {entry.pain_vas}/10
            </p>
          ) : null}
          <BodyMap value={entry.body_map} readOnly />
          {entry.addenda.length ? (
            <ul
              aria-label="Correções"
              className="flex flex-col gap-1 border-l-4 border-[#c89d56] pl-3"
            >
              {entry.addenda.map((a) => (
                <li key={a.id}>
                  <span className="text-muted text-xs">
                    Correção de {a.author},{" "}
                    {formatDateTime(new Date(a.created_at))}:
                  </span>{" "}
                  <span className="whitespace-pre-wrap">{a.body}</span>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {entry.editable ? (
              <button type="button" className={btnSmall} onClick={onEdit}>
                Corrigir
              </button>
            ) : canAddendum && !adding ? (
              <button
                type="button"
                className={btnSmall}
                onClick={() => setAdding(true)}
              >
                Acrescentar correção
              </button>
            ) : null}
          </div>
          {adding ? (
            <form
              className="flex flex-col gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                run(
                  () => addAddendum(entry.id, text),
                  () => {
                    setAdding(false);
                    setText("");
                  },
                );
              }}
            >
              <label className="flex flex-col gap-1 font-semibold">
                Correção (o registo original fica como está)
                <textarea
                  rows={2}
                  maxLength={5000}
                  className="rounded-xl border-0 bg-[#f6f5f1] p-3 font-normal shadow-[inset_0_0_0_1px_#e6e2d9]"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
              </label>
              <div className="flex gap-2">
                <button type="submit" className={btnPrimary} disabled={pending}>
                  Guardar correção
                </button>
                <button
                  type="button"
                  className={btnSmall}
                  onClick={() => setAdding(false)}
                >
                  Cancelar
                </button>
              </div>
            </form>
          ) : null}
          <Msg msg={msg} />
        </div>
      </details>
    </li>
  );
}

/** Uma linha do registo: dor, diagnóstico ou o início do texto. */
function entryLine(e: ClinicalEntry): string {
  const parts: string[] = [];
  if (e.pain_vas !== null) parts.push(`EVA ${e.pain_vas}`);
  const firstAnswer = Object.values(e.data.anamnesis?.answers ?? {}).find(
    (v) => typeof v === "string" && v.trim(),
  ) as string | undefined;
  const text =
    e.data.clinical?.diagnosis_primary ||
    e.body ||
    firstAnswer ||
    e.template_name ||
    "";
  if (text) parts.push(text.replace(/\s+/g, " ").slice(0, 120));
  return parts.join(" · ");
}

const MONTHS = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];
const lisbonDayFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Lisbon",
});
/** "1 dez" (dia de Lisboa). */
const shortDay = (iso: string) => {
  const [, m, d] = lisbonDayFmt.format(new Date(iso)).split("-");
  return `${Number(d)} ${MONTHS[Number(m) - 1]}`;
};

/** Ficha clínica de um utente: alertas, acompanhamentos e registos. */

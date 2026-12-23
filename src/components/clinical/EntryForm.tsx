"use client";

import { formatDate, formatShortDateTime } from "@/lib/time/format";
import { useId, useState, useTransition } from "react";
import { saveEntry } from "@/app/(equipa)/clientes/[id]/clinica/actions";
import {
  carriedAnswers,
  currentSections,
  fieldGroups,
} from "@/lib/clinical/sections";
import {
  ENTRY_KIND_LABEL,
  SECTION_KINDS,
  TEMPLATE_KINDS,
  WRITABLE_KINDS,
  type Answer,
  type BodyPoint,
  type ClinicalEntry,
  type ClinicalEpisode,
  type EntryKind,
  type Template,
  type TemplateField,
} from "@/lib/clinical/types";
import { BodyMap } from "./BodyMap";
import { Question } from "./Question";
import { SectionsFields, sectionsToValues } from "./SectionsFields";
import { VasScale } from "./VasScale";

const input =
  "h-11 w-full rounded-xl border-0 bg-[#f6f5f1] shadow-[inset_0_0_0_1px_#e6e2d9] px-3 outline-none focus:border-[#083050] focus:ring-4 focus:ring-[#083050]/20";

type Part = {
  templateName: string | null;
  fields: TemplateField[];
  answers: Record<string, Answer>;
  /** Respostas trazidas da anamnese anterior (data), para confirmar. */
  carriedFrom?: string | null;
};
const emptyPart: Part = { templateName: null, fields: [], answers: {} };

type Carry = (t: Template) => {
  answers: Record<string, Answer>;
  from: string | null;
};

/** O modelo escolhido já com as respostas trazidas (antecedentes, medicação…). */
function partFor(t: Template | undefined, carry?: Carry): Part {
  if (!t) return emptyPart;
  const c = carry ? carry(t) : { answers: {}, from: null };
  return {
    templateName: t.name,
    fields: t.fields,
    answers: c.answers,
    carriedFrom: c.from,
  };
}

/** Um bloco de perguntas de um modelo (anamnese, exame ou reavaliação). */
function TemplateBlock({
  title,
  label,
  templates,
  part,
  onChange,
  locked,
  carry,
}: {
  title: string;
  label: string;
  templates: Template[];
  part: Part;
  onChange: (p: Part) => void;
  /** Ao corrigir, o modelo já não muda (só as respostas). */
  locked: boolean;
  /** Antecedentes, medicação…: trazer as respostas da anamnese anterior. */
  carry?: Carry;
}) {
  const uid = useId();
  return (
    <section
      aria-label={title}
      className="flex flex-col gap-3 rounded-xl bg-[#f6f5f1] p-3"
    >
      <h3 className="font-semibold">{title}</h3>
      {locked ? (
        part.templateName ? (
          <p className="text-muted text-sm">{part.templateName}</p>
        ) : null
      ) : templates.length === 0 ? (
        <p className="text-muted text-sm">
          Ainda não há modelo para esta especialidade (Definições → Modelos da
          ficha clínica). Escreve nas notas, em baixo.
        </p>
      ) : (
        <label className="flex flex-col gap-1 text-sm font-semibold">
          {label}
          <select
            className={input}
            value={
              templates.find((t) => t.name === part.templateName)?.id ??
              templates[0].id
            }
            onChange={(e) =>
              onChange(
                partFor(
                  templates.find((x) => x.id === e.target.value),
                  carry,
                ),
              )
            }
          >
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {part.carriedFrom ? (
        <p className="rounded-lg bg-[#fff7e6] p-2 text-xs text-[#5c4200]">
          Algumas respostas (antecedentes, medicação…) vêm da anamnese de{" "}
          {formatDate(new Date(part.carriedFrom))}: confirma se estão atuais.
        </p>
      ) : null}
      {fieldGroups(part.fields).map((g) => {
        const qs = g.fields.map((f) => (
          <Question
            key={f.id}
            uid={uid}
            field={f}
            value={part.answers[f.id]}
            onChange={(v) => {
              const next = { ...part.answers };
              if (v === undefined) delete next[f.id];
              else next[f.id] = v;
              onChange({ ...part, answers: next });
            }}
          />
        ));
        return g.highlight ? (
          <div
            key={g.fields[0].id}
            data-testid="highlight-questions"
            className="flex flex-col gap-3 rounded-xl bg-white p-3 shadow-[inset_0_0_0_2px_#c89d56]"
          >
            {qs}
          </div>
        ) : (
          qs
        );
      })}
    </section>
  );
}

/** Escrever (ou corrigir nas primeiras 24 h) um registo da ficha clínica. */
export function EntryForm({
  clientId,
  disciplines,
  episodes,
  entries,
  templates,
  appointments,
  editing,
  defaults,
  onNewProblem,
  onDone,
}: {
  clientId: string;
  /** Especialidades em que esta pessoa pode escrever. */
  disciplines: { id: string; name: string }[];
  episodes: ClinicalEpisode[];
  /** Registos já feitos (para começar a reavaliação com o diagnóstico atual). */
  entries: ClinicalEntry[];
  templates: Template[];
  appointments: { id: string; startsAt: string; service: string }[];
  editing?: ClinicalEntry;
  defaults?: { kind?: EntryKind; appointmentId?: string; episodeId?: string };
  /** "Problema novo? Abrir acompanhamento" (não aparece ao corrigir). */
  onNewProblem?: () => void;
  onDone: (message: string) => void;
}) {
  const uid = useId();
  const defEpisode = episodes.find((e) => e.id === defaults?.episodeId);
  const [kind, setKind] = useState<EntryKind>(
    editing?.kind ?? defaults?.kind ?? "session",
  );
  const [discipline, setDiscipline] = useState(
    editing?.discipline_id ??
      defEpisode?.discipline_id ??
      disciplines[0]?.id ??
      "",
  );
  // Com um só acompanhamento aberto nessa especialidade, fica escolhido.
  const onlyOpen = (d: string) => {
    const open = episodes.filter((e) => e.discipline_id === d && !e.closed_on);
    return open.length === 1 ? open[0].id : "";
  };
  const [episodeId, setEpisodeId] = useState(
    editing
      ? (editing.episode_id ?? "")
      : (defaults?.episodeId ??
          onlyOpen(defEpisode?.discipline_id ?? disciplines[0]?.id ?? "")),
  );
  const [appointmentId, setAppointmentId] = useState(
    editing ? (editing.appointment_id ?? "") : (defaults?.appointmentId ?? ""),
  );
  const tplFor = (d: string, k: EntryKind) =>
    templates.filter((t) => t.disciplineId === d && t.kind === k);
  const carryFor =
    (d: string): Carry =>
    (t) =>
      carriedAnswers(entries, d, t.name, t.fields);
  // Sem «texto livre»: o 1.º modelo da especialidade fica logo escolhido.
  const mainFor = (d: string, k: EntryKind) =>
    TEMPLATE_KINDS.includes(k)
      ? partFor(tplFor(d, k)[0], k === "anamnesis" ? carryFor(d) : undefined)
      : emptyPart;
  const anamnesisFor = (d: string, k: EntryKind) =>
    k === "assessment"
      ? partFor(tplFor(d, "anamnesis")[0], carryFor(d))
      : emptyPart;
  // Perguntas principais (exame / reavaliação / anamnese simples).
  const [main, setMain] = useState<Part>(() =>
    editing
      ? {
          templateName: editing.template_name,
          fields: editing.data.fields ?? [],
          answers: editing.data.answers ?? {},
        }
      : mainFor(discipline, kind),
  );
  // Só na avaliação inicial: a anamnese.
  const [anamnesis, setAnamnesis] = useState<Part>(() =>
    editing
      ? editing.data.anamnesis
        ? {
            templateName: editing.data.anamnesis.template_name,
            fields: editing.data.anamnesis.fields,
            answers: editing.data.anamnesis.answers,
          }
        : emptyPart
      : anamnesisFor(discipline, kind),
  );
  const previous = editing
    ? null
    : currentSections(entries, discipline, episodeId || null);
  const [sections, setSections] = useState(
    sectionsToValues(editing ? editing.data.clinical : previous),
  );
  const [body, setBody] = useState(editing?.body ?? "");
  const [vas, setVas] = useState<number | null>(editing?.pain_vas ?? null);
  const [bodyMap, setBodyMap] = useState<BodyPoint[]>(editing?.body_map ?? []);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"main" | "more">("main");
  const [pending, start] = useTransition();

  const usesTemplate = TEMPLATE_KINDS.includes(kind);
  const usesSections = SECTION_KINDS.includes(kind);
  const tpl = (k: EntryKind) => tplFor(discipline, k);
  const openEpisodes = episodes.filter(
    (e) => e.discipline_id === discipline && !e.closed_on,
  );

  // Mudar de especialidade/acompanhamento: o diagnóstico atual é o desse.
  function refreshSections(d: string, ep: string) {
    if (!editing)
      setSections(sectionsToValues(currentSections(entries, d, ep || null)));
  }

  const showMain =
    usesTemplate &&
    !(
      kind === "assessment" &&
      (editing ? !main.fields.length : !tpl("assessment").length)
    );
  const detailsTab = showMain && kind === "assessment";
  const detailsAnswered = Object.keys(main.answers).length;
  const mainBlock = (
    <TemplateBlock
      title={
        kind === "assessment"
          ? "Mais detalhes"
          : kind === "reassessment"
            ? "Reavaliação"
            : "Perguntas"
      }
      label="Modelo de perguntas"
      templates={tpl(kind)}
      part={main}
      onChange={setMain}
      locked={Boolean(editing)}
      carry={kind === "anamnesis" ? carryFor(discipline) : undefined}
    />
  );

  function submit() {
    setError(null);
    start(async () => {
      const r = await saveEntry({
        id: editing?.id,
        clientId,
        episodeId: episodeId || null,
        disciplineId: discipline,
        appointmentId: appointmentId || null,
        entry: {
          kind,
          body,
          painVas: vas,
          bodyMap,
          fields: usesTemplate ? main.fields : [],
          answers: usesTemplate ? main.answers : {},
          templateName: usesTemplate ? main.templateName : null,
          anamnesis:
            kind === "assessment"
              ? {
                  template_name: anamnesis.templateName,
                  fields: anamnesis.fields,
                  answers: anamnesis.answers,
                }
              : undefined,
          clinical: usesSections ? sections : undefined,
        },
      });
      if (r.ok) onDone(r.message);
      else setError(r.message);
    });
  }

  return (
    <form
      aria-label={editing ? "Corrigir registo" : "Novo registo"}
      className="flex flex-col gap-4 rounded-2xl border border-[#083050]/30 bg-white p-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Tipo de registo
          <select
            className={input}
            value={kind}
            onChange={(e) => {
              const k = e.target.value as EntryKind;
              setKind(k);
              if (!editing) {
                setMain(mainFor(discipline, k));
                setAnamnesis(anamnesisFor(discipline, k));
              }
            }}
          >
            {WRITABLE_KINDS.map((k) => (
              <option key={k} value={k}>
                {ENTRY_KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Especialidade
          <select
            className={input}
            value={discipline}
            disabled={Boolean(editing) || disciplines.length < 2}
            onChange={(e) => {
              const d = e.target.value;
              setDiscipline(d);
              setEpisodeId(onlyOpen(d));
              refreshSections(d, onlyOpen(d));
              setMain(mainFor(d, kind));
              setAnamnesis(anamnesisFor(d, kind));
            }}
          >
            {disciplines.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-col gap-1">
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Acompanhamento
            <select
              className={input}
              value={episodeId}
              onChange={(e) => {
                setEpisodeId(e.target.value);
                refreshSections(discipline, e.target.value);
              }}
            >
              <option value="">— nenhum —</option>
              {openEpisodes.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title}
                </option>
              ))}
            </select>
          </label>
          {onNewProblem ? (
            <button
              type="button"
              className="self-start text-xs font-semibold text-[#083050] underline"
              onClick={onNewProblem}
            >
              Problema novo? Abrir acompanhamento
            </button>
          ) : null}
        </div>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Marcação
          <select
            className={input}
            value={appointmentId}
            onChange={(e) => setAppointmentId(e.target.value)}
          >
            <option value="">— nenhuma —</option>
            {appointments.map((a) => (
              <option key={a.id} value={a.id}>
                {formatShortDateTime(new Date(a.startsAt))} · {a.service}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Na avaliação inicial, o exame (as perguntas «a mais») fica num separador ao
          lado, só se a especialidade tiver modelo de exame. */}
      {detailsTab ? (
        <div
          role="tablist"
          aria-label="Partes da avaliação"
          className="flex gap-4 border-b border-[#ece9e2]"
        >
          {(
            [
              ["main", "Avaliação"],
              [
                "more",
                `Mais detalhes${detailsAnswered ? ` (${detailsAnswered})` : ""}`,
              ],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={`-mb-px border-b-2 px-1 pb-2 text-sm font-semibold ${
                tab === k
                  ? "border-[#c89d56] text-[#083050]"
                  : "border-transparent text-[#5b6b7a]"
              }`}
            >
              {l}
            </button>
          ))}
        </div>
      ) : null}
      <div
        className="flex flex-col gap-4"
        hidden={detailsTab && tab !== "main"}
      >
        {kind === "assessment" ? (
          <TemplateBlock
            title="Anamnese"
            label="Modelo da anamnese"
            templates={tpl("anamnesis")}
            part={anamnesis}
            onChange={setAnamnesis}
            locked={Boolean(editing)}
            carry={carryFor(discipline)}
          />
        ) : null}
        {showMain && !detailsTab ? mainBlock : null}
        {usesSections ? (
          <SectionsFields
            value={sections}
            onChange={setSections}
            prefilledFrom={
              previous
                ? `Vem do registo de ${formatDate(new Date(previous.at))} (${previous.author}).`
                : undefined
            }
          />
        ) : null}
      </div>
      {detailsTab ? (
        <div role="tabpanel" aria-label="Mais detalhes" hidden={tab !== "more"}>
          {mainBlock}
        </div>
      ) : null}

      <div className="flex flex-col gap-1 text-sm">
        <label htmlFor={`${uid}-body`} className="font-semibold">
          {kind === "session" ? "O que se fez na sessão" : "Notas"}
        </label>
        <textarea
          id={`${uid}-body`}
          rows={kind === "session" ? 5 : 3}
          maxLength={20000}
          className="rounded-xl border-0 bg-[#f6f5f1] p-3 shadow-[inset_0_0_0_1px_#e6e2d9]"
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
      </div>

      {kind !== "note" ? <VasScale value={vas} onChange={setVas} /> : null}

      {kind !== "note" ? (
        <details
          open={bodyMap.length > 0}
          className="rounded-xl border border-[#ece9e2] p-3"
        >
          <summary className="cursor-pointer text-sm font-semibold">
            Mapa do corpo{bodyMap.length ? ` (${bodyMap.length})` : ""}
          </summary>
          <div className="mt-3">
            <BodyMap value={bodyMap} onChange={setBodyMap} />
          </div>
        </details>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="rounded-xl bg-[#fdecec] p-3 text-sm text-[#8a1c1c]"
        >
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={pending || !discipline}
          className="h-11 rounded-xl bg-[#083050] px-5 font-semibold text-white disabled:opacity-60"
        >
          {editing ? "Guardar correção" : "Guardar registo"}
        </button>
        <button
          type="button"
          className="h-11 rounded-[10px] bg-[#f1f4f8] px-4 font-semibold text-[#083050]"
          onClick={() => onDone("")}
        >
          Cancelar
        </button>
      </div>
      {!editing ? (
        <p className="text-muted text-xs">
          Podes corrigir este registo durante 24 h. Depois fica fechado e as
          correções são acrescentos (o original fica sempre).
        </p>
      ) : null}
    </form>
  );
}

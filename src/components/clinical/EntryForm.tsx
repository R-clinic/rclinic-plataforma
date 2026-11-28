"use client";

import { useId, useState, useTransition } from "react";
import { saveEntry } from "@/app/(equipa)/clientes/[id]/clinica/actions";
import {
  ENTRY_KIND_LABEL,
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
import { VasScale } from "./VasScale";

const input =
  "h-11 w-full rounded-xl border border-[#c3ccd5] bg-white px-3 outline-none focus:border-[#083050] focus:ring-4 focus:ring-[#083050]/20";
const whenFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

function Question({
  field,
  value,
  onChange,
  uid,
}: {
  field: TemplateField;
  value: Answer | undefined;
  onChange: (v: Answer | undefined) => void;
  uid: string;
}) {
  const id = `${uid}-q-${field.id}`;
  if (field.type === "yesno")
    return (
      <fieldset className="flex flex-col gap-1 text-sm">
        <legend className="font-semibold">{field.label}</legend>
        <div className="flex gap-4">
          {[
            [true, "Sim"],
            [false, "Não"],
          ].map(([v, l]) => (
            <label key={String(v)} className="flex items-center gap-2">
              <input
                type="radio"
                name={id}
                checked={value === v}
                onChange={() => onChange(v as boolean)}
              />
              {l as string}
            </label>
          ))}
        </div>
      </fieldset>
    );
  if (field.type === "choice" || field.type === "multi") {
    const multi = field.type === "multi";
    const arr = Array.isArray(value) ? value : [];
    return (
      <fieldset className="flex flex-col gap-1 text-sm">
        <legend className="font-semibold">{field.label}</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {field.options?.map((o) => (
            <label key={o} className="flex items-center gap-2">
              <input
                type={multi ? "checkbox" : "radio"}
                name={id}
                checked={multi ? arr.includes(o) : value === o}
                onChange={(e) =>
                  onChange(
                    multi
                      ? e.target.checked
                        ? [...arr, o]
                        : arr.filter((x) => x !== o)
                      : o,
                  )
                }
              />
              {o}
            </label>
          ))}
        </div>
      </fieldset>
    );
  }
  return (
    <div className="flex flex-col gap-1 text-sm">
      <label htmlFor={id} className="font-semibold">
        {field.label}
      </label>
      {field.type === "textarea" ? (
        <textarea
          id={id}
          rows={2}
          className="rounded-xl border border-[#c3ccd5] bg-white p-3"
          value={typeof value === "string" ? value : ""}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          id={id}
          className={input}
          value={typeof value === "string" ? value : ""}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  );
}

/** Escrever (ou corrigir nas primeiras 24 h) um registo da ficha clínica. */
export function EntryForm({
  clientId,
  disciplines,
  episodes,
  templates,
  appointments,
  editing,
  defaults,
  onDone,
}: {
  clientId: string;
  /** Especialidades em que esta pessoa pode escrever. */
  disciplines: { id: string; name: string }[];
  episodes: ClinicalEpisode[];
  templates: Template[];
  appointments: { id: string; startsAt: string; service: string }[];
  editing?: ClinicalEntry;
  defaults?: { kind?: EntryKind; appointmentId?: string; episodeId?: string };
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
  const [episodeId, setEpisodeId] = useState(
    editing ? (editing.episode_id ?? "") : (defaults?.episodeId ?? ""),
  );
  const [appointmentId, setAppointmentId] = useState(
    editing ? (editing.appointment_id ?? "") : (defaults?.appointmentId ?? ""),
  );
  const [templateName, setTemplateName] = useState<string | null>(
    editing?.template_name ?? null,
  );
  const [fields, setFields] = useState<TemplateField[]>(
    editing?.data.fields ?? [],
  );
  const [answers, setAnswers] = useState<Record<string, Answer>>(
    editing?.data.answers ?? {},
  );
  const [body, setBody] = useState(editing?.body ?? "");
  const [vas, setVas] = useState<number | null>(editing?.pain_vas ?? null);
  const [bodyMap, setBodyMap] = useState<BodyPoint[]>(editing?.body_map ?? []);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const usesTemplate = TEMPLATE_KINDS.includes(kind);
  const myTemplates = templates.filter(
    (t) => t.disciplineId === discipline && t.kind === kind,
  );
  const openEpisodes = episodes.filter(
    (e) => e.discipline_id === discipline && !e.closed_on,
  );

  function pickTemplate(id: string) {
    const t = myTemplates.find((x) => x.id === id);
    setTemplateName(t?.name ?? null);
    setFields(t?.fields ?? []);
    setAnswers({});
  }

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
          fields: usesTemplate ? fields : [],
          answers: usesTemplate ? answers : {},
          templateName: usesTemplate ? templateName : null,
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
              setKind(e.target.value as EntryKind);
              if (!editing) {
                setTemplateName(null);
                setFields([]);
                setAnswers({});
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
              setDiscipline(e.target.value);
              setEpisodeId("");
            }}
          >
            {disciplines.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Acompanhamento
          <select
            className={input}
            value={episodeId}
            onChange={(e) => setEpisodeId(e.target.value)}
          >
            <option value="">— nenhum —</option>
            {openEpisodes.map((e) => (
              <option key={e.id} value={e.id}>
                {e.title}
              </option>
            ))}
          </select>
        </label>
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
                {whenFmt.format(new Date(a.startsAt))} · {a.service}
              </option>
            ))}
          </select>
        </label>
      </div>

      {usesTemplate ? (
        <div className="flex flex-col gap-3 rounded-xl bg-[#f6f7f9] p-3">
          {editing && editing.template_name ? (
            <p className="text-sm font-semibold">{editing.template_name}</p>
          ) : (
            <label className="flex flex-col gap-1 text-sm font-semibold">
              Modelo de perguntas
              <select
                className={input}
                value={
                  myTemplates.find((t) => t.name === templateName)?.id ?? ""
                }
                onChange={(e) => pickTemplate(e.target.value)}
              >
                <option value="">— sem modelo (texto livre) —</option>
                {myTemplates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {fields.map((f) => (
            <Question
              key={f.id}
              uid={uid}
              field={f}
              value={answers[f.id]}
              onChange={(v) =>
                setAnswers((s) => {
                  const next = { ...s };
                  if (v === undefined) delete next[f.id];
                  else next[f.id] = v;
                  return next;
                })
              }
            />
          ))}
        </div>
      ) : null}

      <div className="flex flex-col gap-1 text-sm">
        <label htmlFor={`${uid}-body`} className="font-semibold">
          {kind === "session" ? "O que se fez na sessão" : "Notas"}
        </label>
        <textarea
          id={`${uid}-body`}
          rows={5}
          maxLength={20000}
          className="rounded-xl border border-[#c3ccd5] bg-white p-3"
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
      </div>

      {kind !== "note" ? <VasScale value={vas} onChange={setVas} /> : null}

      {kind !== "note" ? (
        <details
          open={bodyMap.length > 0}
          className="rounded-xl border border-[#e3e7ec] p-3"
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
          className="h-11 rounded-xl border border-[#d5dbe2] bg-white px-4 font-semibold"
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

"use client";

import { useState, useTransition } from "react";
import {
  addAddendum,
  addAlert,
  addToTeam,
  closeEpisode,
  reopenEpisode,
  openEpisode,
  resolveAlert,
  setAuthorization,
} from "@/app/(equipa)/clientes/[id]/clinica/actions";
import { answerText } from "@/lib/clinical/forms";
import {
  ALERT_KIND_LABEL,
  CLOSE_REASON_LABEL,
  type CloseReason,
  ENTRY_KIND_LABEL,
  PROGNOSIS_LABEL,
  type AlertKind,
  type ClinicalSections,
  type ClinicalEntry,
  type ClinicalEpisode,
  type ClinicalRecord,
  type EntryKind,
  type Template,
} from "@/lib/clinical/types";
import { BodyMap } from "./BodyMap";
import { EntryForm } from "./EntryForm";
import {
  currentSections,
  defaultEntryKind,
  diagnosisHistory,
} from "@/lib/clinical/sections";
import { EvolutionChart } from "./EvolutionChart";
import { Timeline } from "./Timeline";

const dateTimeFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const day = (d: string) =>
  `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const btn =
  "h-10 rounded-xl border border-[#d5dbe2] bg-white px-3 text-sm font-semibold disabled:opacity-60";
const btnPrimary =
  "h-10 rounded-xl bg-[#083050] px-4 text-sm font-semibold text-white disabled:opacity-60";
const field = "h-10 rounded-lg border border-[#c3ccd5] bg-white px-2 text-sm";

type Props = {
  clientId: string;
  record: ClinicalRecord;
  /** Especialidades da pessoa (onde pode escrever). */
  myDisciplines: { id: string; name: string }[];
  disciplineNames: Record<string, string>;
  templates: Template[];
  appointments: { id: string; startsAt: string; service: string }[];
  colleagues: { id: string; name: string }[];
  /** Vindo da agenda: abrir já o registo de sessão desta marcação. */
  startAppointmentId?: string;
  readOnlyUntil?: string | null;
};

function useAct() {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const run = (
    fn: () => Promise<{ ok: boolean; message: string }>,
    after?: () => void,
  ) => {
    setMsg(null);
    start(async () => {
      const r = await fn();
      setMsg({ ok: r.ok, text: r.message });
      if (r.ok) after?.();
    });
  };
  return { msg, pending, run, setMsg };
}

function Msg({
  msg,
  testId,
}: {
  msg: { ok: boolean; text: string } | null;
  testId?: string;
}) {
  if (!msg?.text) return null;
  return (
    <p
      role={msg.ok ? "status" : "alert"}
      data-testid={testId}
      className={`rounded-xl p-3 text-sm ${msg.ok ? "bg-[#e8f4ee] text-[#1f5139]" : "bg-[#fdecec] text-[#8a1c1c]"}`}
    >
      {msg.text}
    </p>
  );
}

function Alerts({
  clientId,
  record,
}: {
  clientId: string;
  record: ClinicalRecord;
}) {
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<AlertKind>("allergy");
  const [text, setText] = useState("");
  const { msg, pending, run } = useAct();
  return (
    <section aria-labelledby="alerts-title" className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="alerts-title" className="text-lg font-semibold">
          Alertas
        </h2>
        {record.can_write && !adding ? (
          <button type="button" className={btn} onClick={() => setAdding(true)}>
            Novo alerta
          </button>
        ) : null}
      </div>
      {record.alerts.length ? (
        <ul aria-label="Alertas" className="flex flex-col gap-2">
          {record.alerts.map((a) => (
            <li
              key={a.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-[#f1b5b0] bg-[#fdecec] px-4 py-2 text-sm text-[#7a1712]"
            >
              <strong>{ALERT_KIND_LABEL[a.kind]}:</strong>
              <span className="flex-1">{a.text}</span>
              <span className="text-xs">
                {a.author} · {day(a.created_at.slice(0, 10))}
              </span>
              {record.can_write ? (
                <button
                  type="button"
                  className="text-xs underline"
                  disabled={pending}
                  onClick={() => run(() => resolveAlert(a.id))}
                >
                  Já não se aplica
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted text-sm">Sem alertas.</p>
      )}
      {adding ? (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(
              () => addAlert(clientId, kind, text),
              () => {
                setText("");
                setAdding(false);
              },
            );
          }}
        >
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Tipo
            <select
              className={field}
              value={kind}
              onChange={(e) => setKind(e.target.value as AlertKind)}
            >
              {(Object.keys(ALERT_KIND_LABEL) as AlertKind[]).map((k) => (
                <option key={k} value={k}>
                  {ALERT_KIND_LABEL[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex min-w-[14rem] flex-1 flex-col gap-1 text-sm font-semibold">
            Alerta
            <input
              className={field}
              maxLength={300}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Ex.: alergia ao látex"
            />
          </label>
          <button type="submit" className={btnPrimary} disabled={pending}>
            Guardar alerta
          </button>
          <button
            type="button"
            className={btn}
            onClick={() => setAdding(false)}
          >
            Cancelar
          </button>
        </form>
      ) : null}
      <Msg msg={msg} />
    </section>
  );
}

function EpisodeCard({
  ep,
  entries,
  clientId,
  canWrite,
  colleagues,
}: {
  ep: ClinicalEpisode;
  entries: ClinicalEntry[];
  clientId: string;
  canWrite: boolean;
  colleagues: { id: string; name: string }[];
}) {
  const [closing, setClosing] = useState(false);
  const [reason, setReason] = useState<CloseReason>("discharge");
  const [note, setNote] = useState("");
  const [colleague, setColleague] = useState("");
  const { msg, pending, run } = useAct();
  const open = !ep.closed_on;
  const notInTeam = colleagues.filter(
    (c) => !ep.team.some((t) => t.id === c.id),
  );
  const notAuthorized = colleagues.filter(
    (c) =>
      !(ep.authorized ?? []).some((a) => a.id === c.id) &&
      !ep.team.some((t) => t.id === c.id),
  );
  return (
    <li className="flex flex-col gap-2 rounded-xl border border-[#e3e7ec] bg-white p-4 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-base font-semibold">{ep.title}</span>
        <span
          className={`rounded px-2 py-0.5 text-xs font-semibold ${open ? "bg-[#e8f4ee] text-[#1f5139]" : "bg-[#f1f3f6] text-[#33475a]"}`}
        >
          {open
            ? "Em acompanhamento"
            : `${ep.close_reason === "discharge" || !ep.close_reason ? "Alta" : "Terminado"} a ${day(ep.closed_on!)}`}
        </span>
      </div>
      <span className="text-muted">
        {ep.discipline}
        {ep.restricted ? " (reservada)" : ""} · desde {day(ep.opened_on)} ·
        equipa: {ep.team.map((t) => t.name).join(", ")}
      </span>
      <CurrentPlan entries={entries} ep={ep} />
      {!open && ep.close_reason && ep.close_reason !== "discharge" ? (
        <p>{CLOSE_REASON_LABEL[ep.close_reason]}</p>
      ) : null}
      {ep.close_note ? <p>Nota: {ep.close_note}</p> : null}
      {!open && canWrite ? (
        <button
          type="button"
          className={`${btn} self-start`}
          disabled={pending}
          onClick={() => run(() => reopenEpisode(ep.id))}
        >
          Reabrir (o mesmo problema voltou)
        </button>
      ) : null}
      {ep.restricted && ep.authorized?.length ? (
        <p className="text-muted">
          Colegas autorizados: {ep.authorized.map((a) => a.name).join(", ")}
        </p>
      ) : null}
      {canWrite && open ? (
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold">
              {ep.restricted
                ? "Autorizar colega a ver"
                : "Acrescentar colega à equipa"}
            </span>
            <select
              className={field}
              value={colleague}
              onChange={(e) => setColleague(e.target.value)}
            >
              <option value="">— escolher —</option>
              {(ep.restricted ? notAuthorized : notInTeam).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className={btn}
            disabled={pending || !colleague}
            onClick={() =>
              run(
                () =>
                  ep.restricted
                    ? setAuthorization({
                        clientId,
                        disciplineId: ep.discipline_id,
                        staffId: colleague,
                        allow: true,
                      })
                    : addToTeam(ep.id, colleague),
                () => setColleague(""),
              )
            }
          >
            {ep.restricted ? "Autorizar" : "Acrescentar"}
          </button>
          {ep.restricted
            ? ep.authorized?.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  className="text-xs underline"
                  disabled={pending}
                  onClick={() =>
                    run(() =>
                      setAuthorization({
                        clientId,
                        disciplineId: ep.discipline_id,
                        staffId: a.id,
                        allow: false,
                      }),
                    )
                  }
                >
                  Retirar {a.name}
                </button>
              ))
            : null}
          {!closing ? (
            <button
              type="button"
              className={btn}
              onClick={() => setClosing(true)}
            >
              Terminar acompanhamento
            </button>
          ) : null}
        </div>
      ) : null}
      {closing ? (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(
              () => closeEpisode(ep.id, reason, note),
              () => setClosing(false),
            );
          }}
        >
          <fieldset className="flex flex-col gap-1">
            <legend className="font-semibold">Motivo</legend>
            {(Object.keys(CLOSE_REASON_LABEL) as CloseReason[]).map((r) => (
              <label key={r} className="flex items-center gap-2">
                <input
                  type="radio"
                  name={`close-${ep.id}`}
                  checked={reason === r}
                  onChange={() => setReason(r)}
                />
                {CLOSE_REASON_LABEL[r]}
              </label>
            ))}
          </fieldset>
          <label className="flex flex-col gap-1 font-semibold">
            Nota (opcional)
            <textarea
              rows={2}
              maxLength={2000}
              className="rounded-xl border border-[#c3ccd5] bg-white p-3 font-normal"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <div className="flex gap-2">
            <button type="submit" className={btnPrimary} disabled={pending}>
              Confirmar
            </button>
            <button
              type="button"
              className={btn}
              onClick={() => setClosing(false)}
            >
              Cancelar
            </button>
          </div>
        </form>
      ) : null}
      <Msg msg={msg} />
    </li>
  );
}

function NewEpisode({
  clientId,
  disciplines,
  colleagues,
  onDone,
}: {
  clientId: string;
  disciplines: { id: string; name: string }[];
  colleagues: { id: string; name: string }[];
  onDone: (m: string, created?: { id: string; discipline: string }) => void;
}) {
  const [discipline, setDiscipline] = useState(disciplines[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [team, setTeam] = useState<string[]>([]);
  const { msg, pending, run } = useAct();
  return (
    <form
      aria-label="Novo acompanhamento"
      className="flex flex-col gap-3 rounded-2xl border border-[#083050]/30 bg-white p-4 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const r = await openEpisode({
            clientId,
            disciplineId: discipline,
            title,
            team,
          });
          if (r.ok)
            onDone(
              "Acompanhamento aberto.",
              r.id ? { id: r.id, discipline } : undefined,
            );
          return r;
        });
      }}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[12rem_1fr]">
        <label className="flex flex-col gap-1 font-semibold">
          Especialidade
          <select
            className={`${field} h-11`}
            value={discipline}
            onChange={(e) => setDiscipline(e.target.value)}
          >
            {disciplines.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 font-semibold">
          Motivo do acompanhamento
          <input
            className={`${field} h-11`}
            maxLength={120}
            placeholder="Ex.: lombalgia mecânica"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
      </div>
      {colleagues.length ? (
        <fieldset className="flex flex-col gap-1">
          <legend className="font-semibold">
            Colegas na equipa (opcional)
          </legend>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {colleagues.map((c) => (
              <label key={c.id} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={team.includes(c.id)}
                  onChange={(e) =>
                    setTeam((t) =>
                      e.target.checked
                        ? [...t, c.id]
                        : t.filter((x) => x !== c.id),
                    )
                  }
                />
                {c.name}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      <Msg msg={msg} />
      <div className="flex gap-2">
        <button type="submit" className={btnPrimary} disabled={pending}>
          Abrir acompanhamento
        </button>
        <button type="button" className={btn} onClick={() => onDone("")}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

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
          <div key={f.id}>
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
      className="grid grid-cols-1 gap-2 rounded-xl bg-[#f6f7f9] p-3 sm:grid-cols-2"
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
function CurrentPlan({
  entries,
  ep,
}: {
  entries: ClinicalEntry[];
  ep: ClinicalEpisode;
}) {
  const now = currentSections(entries, ep.discipline_id, ep.id);
  const history = diagnosisHistory(entries, ep.discipline_id, ep.id);
  if (!now) return null;
  return (
    <div data-testid="current-plan" className="flex flex-col gap-1">
      {now.diagnosis_primary ? (
        <p>
          <strong>Diagnóstico:</strong> {now.diagnosis_primary}
          {now.prognosis
            ? ` · prognóstico ${PROGNOSIS_LABEL[now.prognosis].toLowerCase()}`
            : ""}
        </p>
      ) : null}
      {now.plan_sessions || now.plan_frequency ? (
        <p className="text-muted">
          Plano:{" "}
          {[
            now.plan_frequency,
            now.plan_sessions ? `${now.plan_sessions} sessões previstas` : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      ) : null}
      {history.length > 1 ? (
        <details>
          <summary className="cursor-pointer text-xs font-semibold">
            Histórico do diagnóstico ({history.length})
          </summary>
          <ul className="mt-1 flex flex-col gap-0.5 text-xs">
            {history.map((h) => (
              <li key={h.at}>
                {day(h.at.slice(0, 10))} · {h.text} ({h.author})
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

function EntryCard({
  entry,
  disciplineName,
  episodeTitle,
  canAddendum,
  onEdit,
}: {
  entry: ClinicalEntry;
  disciplineName: string;
  episodeTitle?: string;
  canAddendum: boolean;
  onEdit: () => void;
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
      className="flex flex-col gap-2 rounded-xl border border-[#e3e7ec] bg-white p-4 text-sm"
      aria-label={`${ENTRY_KIND_LABEL[entry.kind]} de ${dateTimeFmt.format(new Date(entry.created_at))}`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-semibold">
          {ENTRY_KIND_LABEL[entry.kind]}
          {entry.template_name ? ` · ${entry.template_name}` : ""}
        </span>
        <span className="text-muted text-xs">
          {dateTimeFmt.format(new Date(entry.created_at))} · {entry.author}
          {entry.updated_at !== entry.created_at ? " · corrigido" : ""}
        </span>
      </div>
      <span className="text-muted text-xs">
        {disciplineName}
        {episodeTitle ? ` · ${episodeTitle}` : ""}
        {entry.appointment_at
          ? ` · marcação de ${dateTimeFmt.format(new Date(entry.appointment_at))}`
          : ""}
      </span>
      {entry.data.anamnesis ? (
        <Answers
          title={`Anamnese${entry.data.anamnesis.template_name ? ` · ${entry.data.anamnesis.template_name}` : ""}`}
          fields={entry.data.anamnesis.fields}
          answers={entry.data.anamnesis.answers}
        />
      ) : null}
      {fields.length && entry.kind === "assessment" ? (
        <p className="font-semibold">Exame / avaliação</p>
      ) : null}
      {fields.length ? (
        <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {fields.map((f) => (
            <div key={f.id}>
              <dt className="text-muted text-xs">{f.label}</dt>
              <dd className="whitespace-pre-wrap">
                {answerText(answers[f.id], f.unit)}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      {entry.data.clinical ? <SectionsView s={entry.data.clinical} /> : null}
      {entry.body ? <p className="whitespace-pre-wrap">{entry.body}</p> : null}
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
                {dateTimeFmt.format(new Date(a.created_at))}:
              </span>{" "}
              <span className="whitespace-pre-wrap">{a.body}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {entry.editable ? (
          <button type="button" className={btn} onClick={onEdit}>
            Corrigir
          </button>
        ) : canAddendum && !adding ? (
          <button type="button" className={btn} onClick={() => setAdding(true)}>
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
              className="rounded-xl border border-[#c3ccd5] bg-white p-3 font-normal"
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
              className={btn}
              onClick={() => setAdding(false)}
            >
              Cancelar
            </button>
          </div>
        </form>
      ) : null}
      <Msg msg={msg} />
    </li>
  );
}

/** Ficha clínica de um utente: alertas, acompanhamentos e registos. */
export function ClinicalRecordView(props: Props) {
  const { clientId, record, myDisciplines, disciplineNames } = props;
  const [mode, setMode] = useState<
    | { kind: "none" }
    | {
        kind: "entry";
        editing?: ClinicalEntry;
        defaultKind?: EntryKind;
        episodeId?: string;
      }
    | { kind: "episode"; thenEntry?: boolean }
    | { kind: "choose"; discipline: string }
  >(
    props.startAppointmentId && record.can_write
      ? {
          kind: "entry",
          defaultKind: defaultEntryKind(
            record.entries,
            props.myDisciplines[0]?.id ?? "",
            null,
          ),
        }
      : { kind: "none" },
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [reopening, startReopen] = useTransition();
  const [filter, setFilter] = useState("");
  const canWrite = record.can_write && myDisciplines.length > 0;
  const episodeTitle = new Map(record.episodes.map((e) => [e.id, e.title]));
  const entries = filter
    ? record.entries.filter((e) => e.episode_id === filter)
    : record.entries;
  const myIds = new Set(myDisciplines.map((d) => d.id));
  // "Novo registo": com acompanhamento aberto continua nele; sem nenhum aberto mas
  // com histórico, pergunta se é o mesmo problema (reabrir) ou um problema novo.
  function newEntry() {
    const d =
      (filter
        ? record.episodes.find((e) => e.id === filter)?.discipline_id
        : undefined) ??
      myDisciplines[0]?.id ??
      "";
    const inD = record.episodes.filter((e) => e.discipline_id === d);
    if (!filter && inD.length && inD.every((e) => e.closed_on)) {
      setMode({ kind: "choose", discipline: d });
      return;
    }
    const open = inD.filter((e) => !e.closed_on);
    const ep = filter || (open.length === 1 ? open[0].id : "");
    setMode({
      kind: "entry",
      episodeId: ep || undefined,
      defaultKind: defaultEntryKind(record.entries, d, ep || null),
    });
  }

  const done = (m: string) => {
    setNotice(m || null);
    setMode({ kind: "none" });
  };

  return (
    <div className="flex flex-col gap-6">
      {!record.can_write ? (
        <p className="rounded-xl bg-[#fff4dd] p-3 text-sm text-[#5c3a00]">
          Estás a ver esta ficha com um motivo registado
          {props.readOnlyUntil
            ? ` (até às ${new Intl.DateTimeFormat("pt-PT", { timeZone: "Europe/Lisbon", hour: "2-digit", minute: "2-digit" }).format(new Date(props.readOnlyUntil))})`
            : ""}
          . Só podes ler: escreve na ficha quem acompanha o utente.
        </p>
      ) : null}

      <Alerts clientId={clientId} record={record} />

      <Timeline
        episodes={record.episodes}
        entries={record.entries}
        disciplineName={(id) => disciplineNames[id] ?? id}
      />

      <section aria-labelledby="ep-title" className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="ep-title" className="text-lg font-semibold">
            Acompanhamentos
          </h2>
          {canWrite && mode.kind !== "episode" ? (
            <button
              type="button"
              className={btn}
              onClick={() => setMode({ kind: "episode" })}
            >
              Novo acompanhamento
            </button>
          ) : null}
        </div>
        {mode.kind === "episode" ? (
          <NewEpisode
            clientId={clientId}
            disciplines={myDisciplines}
            colleagues={props.colleagues}
            onDone={(m, created) => {
              if (mode.thenEntry && created)
                setMode({
                  kind: "entry",
                  episodeId: created.id,
                  defaultKind: "assessment",
                });
              else done(m);
            }}
          />
        ) : null}
        {record.episodes.length ? (
          <ul aria-label="Acompanhamentos" className="flex flex-col gap-2">
            {record.episodes.map((ep) => (
              <EpisodeCard
                key={ep.id}
                ep={ep}
                entries={record.entries}
                clientId={clientId}
                canWrite={canWrite && myIds.has(ep.discipline_id)}
                colleagues={props.colleagues}
              />
            ))}
          </ul>
        ) : (
          <p className="text-muted text-sm">Ainda não há acompanhamentos.</p>
        )}
      </section>

      <EvolutionChart key={filter || "all"} entries={entries} />

      <section aria-labelledby="entries-title" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="entries-title" className="text-lg font-semibold">
            Registos
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {record.episodes.length ? (
              <select
                aria-label="Mostrar registos do acompanhamento"
                className={field}
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="">Todos os acompanhamentos</option>
                {record.episodes.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title}
                  </option>
                ))}
              </select>
            ) : null}
            {canWrite && mode.kind !== "entry" ? (
              <button
                type="button"
                className={btnPrimary}
                onClick={() => {
                  setNotice(null);
                  newEntry();
                }}
              >
                Novo registo
              </button>
            ) : null}
          </div>
        </div>
        {notice ? (
          <p
            role="status"
            data-testid="clinical-result"
            className="rounded-xl bg-[#e8f4ee] p-3 text-sm text-[#1f5139]"
          >
            {notice}
          </p>
        ) : null}
        {mode.kind === "choose" ? (
          <section
            aria-label="Mesmo problema ou problema novo"
            className="flex flex-col gap-3 rounded-2xl border border-[#083050]/30 bg-white p-4 text-sm"
          >
            <p className="font-semibold">
              Este utente já foi acompanhado em{" "}
              {disciplineNames[mode.discipline] ?? mode.discipline}. É o mesmo
              problema ou um problema novo?
            </p>
            <ul className="flex flex-col gap-2">
              {record.episodes
                .filter((e) => e.discipline_id === mode.discipline)
                .map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className={btn}
                      disabled={reopening}
                      onClick={() =>
                        startReopen(async () => {
                          const r = await reopenEpisode(e.id);
                          if (r.ok)
                            setMode({
                              kind: "entry",
                              episodeId: e.id,
                              defaultKind: "reassessment",
                            });
                          else setNotice(r.message);
                        })
                      }
                    >
                      Mesmo problema: reabrir «{e.title}»
                    </button>
                    <span className="text-muted text-xs">
                      {e.close_reason
                        ? CLOSE_REASON_LABEL[e.close_reason]
                        : "Terminado"}{" "}
                      a {day(e.closed_on!)}
                    </span>
                  </li>
                ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={btnPrimary}
                onClick={() => setMode({ kind: "episode", thenEntry: true })}
              >
                Problema novo: abrir acompanhamento
              </button>
              <button
                type="button"
                className={btn}
                onClick={() => setMode({ kind: "none" })}
              >
                Cancelar
              </button>
            </div>
          </section>
        ) : null}
        {mode.kind === "entry" ? (
          <EntryForm
            key={mode.editing?.id ?? "new"}
            clientId={clientId}
            disciplines={myDisciplines}
            episodes={record.episodes}
            entries={record.entries}
            templates={props.templates}
            appointments={props.appointments}
            editing={mode.editing}
            defaults={{
              kind: mode.defaultKind,
              appointmentId: mode.editing
                ? undefined
                : props.startAppointmentId,
              episodeId: mode.episodeId ?? (filter || undefined),
            }}
            onNewProblem={
              mode.editing
                ? undefined
                : () => setMode({ kind: "episode", thenEntry: true })
            }
            onDone={done}
          />
        ) : null}
        {entries.length ? (
          <ul aria-label="Registos" className="flex flex-col gap-2">
            {entries.map((e) => (
              <EntryCard
                key={e.id}
                entry={e}
                disciplineName={
                  disciplineNames[e.discipline_id] ?? e.discipline_id
                }
                episodeTitle={
                  e.episode_id ? episodeTitle.get(e.episode_id) : undefined
                }
                canAddendum={record.can_write && myIds.has(e.discipline_id)}
                onEdit={() => {
                  setNotice(null);
                  setMode({ kind: "entry", editing: e });
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              />
            ))}
          </ul>
        ) : (
          <p className="text-muted text-sm">Ainda não há registos.</p>
        )}
      </section>
    </div>
  );
}

"use client";

import { btnPrimary, btnSmall, card } from "./styles";
import { formatDateKey, formatHour } from "@/lib/time/format";
import { useState, useTransition } from "react";
import { reopenEpisode } from "@/app/(equipa)/clientes/[id]/clinica/actions";
import {
  CLOSE_REASON_LABEL,
  type ClinicalEntry,
  type ClinicalRecord,
  type EntryKind,
  type Template,
} from "@/lib/clinical/types";
import { EntryForm } from "./EntryForm";
import { defaultEntryKind } from "@/lib/clinical/sections";
import { EvolutionChart } from "./EvolutionChart";
import { Timeline } from "./Timeline";
import { Alerts } from "./RecordAlerts";
import { EpisodeCard, NewEpisode } from "./RecordEpisode";
import { EntryCard } from "./RecordEntry";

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
  // Com um só problema em curso, abre já nele; senão mostra "Todos".
  const [filter, setFilter] = useState(() => {
    const open = record.episodes.filter((e) => !e.closed_on);
    return open.length === 1 ? open[0].id : "";
  });
  const canWrite = record.can_write && myDisciplines.length > 0;
  const episodeTitle = new Map(record.episodes.map((e) => [e.id, e.title]));
  const selected = record.episodes.find((e) => e.id === filter);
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
    const sel = record.episodes.find((e) => e.id === filter);
    if (
      (!filter || sel?.closed_on) &&
      inD.length &&
      inD.every((e) => e.closed_on)
    ) {
      setMode({ kind: "choose", discipline: d });
      return;
    }
    const open = inD.filter((e) => !e.closed_on);
    const ep =
      (sel && !sel.closed_on ? filter : "") ||
      (open.length === 1 ? open[0].id : "");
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
    <div className="flex flex-col gap-5">
      {!record.can_write ? (
        <p className="rounded-xl bg-[#fff4dd] p-3 text-sm text-[#5c3a00]">
          Estás a ver esta ficha com um motivo registado
          {props.readOnlyUntil
            ? ` (até às ${formatHour(props.readOnlyUntil)})`
            : ""}
          . Só podes ler: escreve na ficha quem acompanha o utente.
        </p>
      ) : null}

      <Alerts clientId={clientId} record={record} />

      <div className="flex flex-wrap items-stretch gap-x-6 gap-y-2 shadow-[inset_0_-1px_0_#e6e2d9]">
        <div
          role="tablist"
          aria-label="Problemas"
          className="flex flex-wrap gap-x-6"
        >
          {record.episodes.map((ep) => {
            const on = filter === ep.id;
            return (
              <button
                key={ep.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setFilter(ep.id)}
                className={`flex flex-col items-start gap-0.5 pt-1 pb-3 text-left ${on ? "text-[#083050] shadow-[inset_0_-2px_0_#c89d56]" : "text-[#33475a]"}`}
              >
                <strong className="text-[15px]">{ep.title}</strong>
                <span
                  className={`text-xs ${ep.closed_on ? "text-[#5b6b7a]" : "font-semibold text-[#2a6a4c]"}`}
                >
                  {ep.closed_on
                    ? `${ep.close_reason && ep.close_reason !== "discharge" ? "Terminado" : "Alta"} a ${formatDateKey(ep.closed_on)}`
                    : "Em curso"}
                </span>
              </button>
            );
          })}
          {record.episodes.length ? (
            <button
              type="button"
              role="tab"
              aria-selected={!filter}
              onClick={() => setFilter("")}
              className={`flex flex-col items-start gap-0.5 pt-1 pb-3 text-left ${!filter ? "text-[#083050] shadow-[inset_0_-2px_0_#c89d56]" : "text-[#33475a]"}`}
            >
              <strong className="text-[15px]">Todos</strong>
              <span className="text-xs text-[#5b6b7a]">linha do tempo</span>
            </button>
          ) : (
            <p className="text-muted pb-3 text-sm">
              Ainda não há problemas (acompanhamentos).
            </p>
          )}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2 pb-2">
          {canWrite && mode.kind !== "episode" ? (
            <button
              type="button"
              className={btnSmall}
              onClick={() => setMode({ kind: "episode" })}
            >
              Problema novo
            </button>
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

      {mode.kind === "episode" ? (
        <NewEpisode
          clientId={clientId}
          disciplines={myDisciplines}
          colleagues={props.colleagues}
          onDone={(m, created) => {
            if (created) setFilter(created.id);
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

      {selected ? (
        <EpisodeCard
          key={`ep-${selected.id}`}
          ep={selected}
          entries={record.entries}
          clientId={clientId}
          canWrite={canWrite && myIds.has(selected.discipline_id)}
          colleagues={props.colleagues}
        />
      ) : record.episodes.length ? (
        <Timeline
          episodes={record.episodes}
          entries={record.entries}
          disciplineName={(id) => disciplineNames[id] ?? id}
        />
      ) : null}

      <EvolutionChart key={`chart-${filter || "all"}`} entries={entries} />

      <section
        aria-labelledby="entries-title"
        className={`${card} flex flex-col gap-1 px-5 pt-4 pb-3 sm:px-6`}
      >
        <h2
          id="entries-title"
          className="text-[11px] font-bold tracking-[0.1em] text-[#5b6b7a] uppercase"
        >
          Registos{selected ? ` · ${selected.title}` : ""}
        </h2>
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
                      className={btnSmall}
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
                      a {formatDateKey(e.closed_on!)}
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
                className={btnSmall}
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
          <ul aria-label="Registos" className="flex flex-col">
            {entries.map((e, i) => (
              <EntryCard
                key={e.id}
                defaultOpen={i === 0}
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

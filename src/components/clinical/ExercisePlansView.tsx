"use client";

import { useState, useTransition } from "react";
import {
  endExercisePlan,
  saveExercisePlan,
} from "@/app/(equipa)/clientes/[id]/clinica/actions";
import { doseText } from "@/lib/clinical/exercises";
import type {
  ClinicalRecord,
  ExerciseItem,
  ExercisePlan,
  LibraryExercise,
} from "@/lib/clinical/types";

const btn =
  "h-10 rounded-[10px] bg-[#f1f4f8] text-[#083050] px-3 text-sm font-semibold disabled:opacity-60";
const btnPrimary =
  "h-10 rounded-xl bg-[#083050] px-4 text-sm font-semibold text-white disabled:opacity-60";
const field =
  "h-10 rounded-[10px] border-0 bg-[#f6f5f1] shadow-[inset_0_0_0_1px_#e6e2d9] px-2 text-sm";
const day = (iso: string) =>
  new Intl.DateTimeFormat("pt-PT", {
    timeZone: "Europe/Lisbon",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(iso));

type Row = Omit<ExerciseItem, "sets" | "reps" | "hold_seconds"> & {
  key: number;
  sets: string;
  reps: string;
  hold_seconds: string;
};
let seq = 0;
const toRow = (i: Partial<ExerciseItem>): Row => ({
  key: ++seq,
  exercise_id: i.exercise_id ?? null,
  name: i.name ?? "",
  instructions: i.instructions ?? null,
  video_url: i.video_url ?? null,
  sets: i.sets ? String(i.sets) : "",
  reps: i.reps ? String(i.reps) : "",
  hold_seconds: i.hold_seconds ? String(i.hold_seconds) : "",
  frequency: i.frequency ?? null,
  notes: i.notes ?? null,
});

function PlanEditor({
  clientId,
  record,
  myDisciplines,
  library,
  initial,
  onDone,
}: {
  clientId: string;
  record: ClinicalRecord;
  myDisciplines: { id: string; name: string }[];
  library: LibraryExercise[];
  initial: ExercisePlan | null;
  onDone: (m?: string) => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? "Exercícios para casa");
  const [discipline, setDiscipline] = useState(
    initial?.discipline_id ?? myDisciplines[0]?.id ?? "",
  );
  const [episodeId, setEpisodeId] = useState(initial?.episode_id ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [rows, setRows] = useState<Row[]>(
    (initial?.items ?? []).map((i) => toRow(i)),
  );
  const [pick, setPick] = useState("");
  const [saveToLibrary, setSaveToLibrary] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const update = (key: number, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  return (
    <form
      aria-label={
        initial ? "Editar plano de exercícios" : "Novo plano de exercícios"
      }
      className="flex flex-col gap-3 rounded-2xl border border-[#083050]/30 bg-white p-4 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const r = await saveExercisePlan({
            id: initial?.id,
            clientId,
            episodeId: episodeId || null,
            disciplineId: discipline,
            title,
            notes,
            saveToLibrary,
            items: rows.map((r) => ({
              exercise_id: r.exercise_id,
              name: r.name,
              instructions: r.instructions,
              video_url: r.video_url,
              sets: r.sets,
              reps: r.reps,
              hold_seconds: r.hold_seconds,
              frequency: r.frequency,
              notes: r.notes,
            })),
          });
          if (r.ok) onDone(r.message);
          else setError(r.message);
        });
      }}
    >
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-[14rem] flex-1 flex-col gap-1 font-semibold">
          Nome do plano
          <input
            className={field}
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        {!initial ? (
          <label className="flex flex-col gap-1 font-semibold">
            Especialidade
            <select
              className={field}
              value={discipline}
              disabled={myDisciplines.length < 2}
              onChange={(e) => {
                setDiscipline(e.target.value);
                setEpisodeId("");
              }}
            >
              {myDisciplines.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="flex flex-col gap-1 font-semibold">
          Acompanhamento
          <select
            className={field}
            value={episodeId}
            onChange={(e) => setEpisodeId(e.target.value)}
          >
            <option value="">— nenhum —</option>
            {record.episodes
              .filter((e) => e.discipline_id === discipline && !e.closed_on)
              .map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title}
                </option>
              ))}
          </select>
        </label>
      </div>

      <ol aria-label="Exercícios do plano" className="flex flex-col gap-2">
        {rows.map((r, i) => (
          <li
            key={r.key}
            className="flex flex-col gap-2 rounded-xl bg-[#f6f5f1] p-3"
          >
            <div className="flex flex-wrap items-end gap-2">
              <span className="w-6 font-semibold">{i + 1}.</span>
              <label className="flex min-w-[12rem] flex-1 flex-col gap-1">
                <span className="text-xs font-semibold">Exercício</span>
                <input
                  className={field}
                  maxLength={120}
                  value={r.name}
                  onChange={(e) =>
                    update(r.key, { name: e.target.value, exercise_id: null })
                  }
                />
              </label>
              {(
                [
                  ["sets", "Séries"],
                  ["reps", "Repetições"],
                  ["hold_seconds", "Manter (s)"],
                ] as const
              ).map(([k, l]) => (
                <label key={k} className="flex flex-col gap-1">
                  <span className="text-xs font-semibold">{l}</span>
                  <input
                    className={`${field} w-24`}
                    inputMode="numeric"
                    aria-label={`${l} do exercício ${i + 1}`}
                    value={r[k]}
                    onChange={(e) =>
                      update(r.key, {
                        [k]: e.target.value.replace(/\D/g, "").slice(0, 3),
                      })
                    }
                  />
                </label>
              ))}
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold">Quantas vezes</span>
                <input
                  className={`${field} w-32`}
                  maxLength={80}
                  placeholder="Ex.: 2x/dia"
                  value={r.frequency ?? ""}
                  onChange={(e) => update(r.key, { frequency: e.target.value })}
                />
              </label>
              <button
                type="button"
                className={btn}
                aria-label={`Tirar exercício ${i + 1}`}
                onClick={() =>
                  setRows((rs) => rs.filter((x) => x.key !== r.key))
                }
              >
                Tirar
              </button>
            </div>
            <label className="flex flex-col gap-1 pl-8">
              <span className="text-xs font-semibold">Como fazer</span>
              <textarea
                rows={2}
                maxLength={3000}
                className="rounded-[10px] border-0 bg-[#f6f5f1] p-2 shadow-[inset_0_0_0_1px_#e6e2d9]"
                value={r.instructions ?? ""}
                onChange={(e) =>
                  update(r.key, { instructions: e.target.value })
                }
              />
            </label>
            <div className="flex flex-wrap gap-2 pl-8">
              <label className="flex min-w-[14rem] flex-1 flex-col gap-1">
                <span className="text-xs font-semibold">
                  Vídeo (endereço https, opcional)
                </span>
                <input
                  className={field}
                  maxLength={500}
                  value={r.video_url ?? ""}
                  onChange={(e) => update(r.key, { video_url: e.target.value })}
                />
              </label>
              <label className="flex min-w-[14rem] flex-1 flex-col gap-1">
                <span className="text-xs font-semibold">
                  Nota para o utente (opcional)
                </span>
                <input
                  className={field}
                  maxLength={500}
                  value={r.notes ?? ""}
                  onChange={(e) => update(r.key, { notes: e.target.value })}
                />
              </label>
            </div>
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-[14rem] flex-1 flex-col gap-1 font-semibold">
          Acrescentar da biblioteca
          <select
            className={field}
            value={pick}
            onChange={(e) => setPick(e.target.value)}
          >
            <option value="">— escolher —</option>
            {library.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className={btn}
          disabled={!pick}
          onClick={() => {
            const l = library.find((x) => x.id === pick);
            if (l)
              setRows((rs) => [
                ...rs,
                toRow({
                  exercise_id: l.id,
                  name: l.name,
                  instructions: l.instructions,
                  video_url: l.videoUrl,
                }),
              ]);
            setPick("");
          }}
        >
          Acrescentar
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => setRows((rs) => [...rs, toRow({})])}
        >
          Exercício novo
        </button>
      </div>
      {rows.some((r) => !r.exercise_id) ? (
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            className="size-5"
            checked={saveToLibrary}
            onChange={(e) => setSaveToLibrary(e.target.checked)}
          />
          Guardar também os exercícios novos na biblioteca
        </label>
      ) : null}
      <label className="flex flex-col gap-1 font-semibold">
        Indicações gerais (opcional)
        <textarea
          rows={2}
          maxLength={3000}
          className="rounded-xl border-0 bg-[#f6f5f1] p-3 font-normal shadow-[inset_0_0_0_1px_#e6e2d9]"
          placeholder="Ex.: parar se a dor aumentar."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </label>
      {error ? (
        <p role="alert" className="rounded-xl bg-[#fdecec] p-3 text-[#8a1c1c]">
          {error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <button type="submit" className={btnPrimary} disabled={pending}>
          {initial ? "Guardar plano" : "Criar plano"}
        </button>
        <button type="button" className={btn} onClick={() => onDone()}>
          Cancelar
        </button>
      </div>
      <p className="text-muted text-xs">
        O utente vê o plano no portal, em «Exercícios», enquanto não o
        terminares.
      </p>
    </form>
  );
}

/** Planos de exercícios do utente (partilhados no portal). */
export function ExercisePlansView({
  clientId,
  record,
  plans,
  library,
  myDisciplines,
  disciplineNames,
}: {
  clientId: string;
  record: ClinicalRecord;
  plans: ExercisePlan[];
  library: LibraryExercise[];
  myDisciplines: { id: string; name: string }[];
  disciplineNames: Record<string, string>;
}) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [pending, start] = useTransition();
  const canWrite = record.can_write && myDisciplines.length > 0;
  const mine = new Set(myDisciplines.map((d) => d.id));
  const done = (m?: string) => {
    if (m) setNotice({ ok: true, text: m });
    setEditing(null);
  };

  return (
    <section
      aria-labelledby="ex-title"
      className="shadow-card flex flex-col gap-2 rounded-[22px] bg-white p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="ex-title" className="text-[15px] font-bold">
          Exercícios
        </h2>
        {canWrite && editing !== "new" ? (
          <button
            type="button"
            className={btn}
            onClick={() => {
              setNotice(null);
              setEditing("new");
            }}
          >
            Novo plano de exercícios
          </button>
        ) : null}
      </div>
      {notice ? (
        <p
          role={notice.ok ? "status" : "alert"}
          data-testid="exercise-result"
          className={`rounded-xl p-3 text-sm ${notice.ok ? "bg-[#e8f4ee] text-[#1f5139]" : "bg-[#fdecec] text-[#8a1c1c]"}`}
        >
          {notice.text}
        </p>
      ) : null}
      {editing === "new" ? (
        <PlanEditor
          clientId={clientId}
          record={record}
          myDisciplines={myDisciplines}
          library={library}
          initial={null}
          onDone={done}
        />
      ) : null}
      {plans.length ? (
        <ul aria-label="Planos de exercícios" className="flex flex-col gap-2">
          {plans.map((p) =>
            editing === p.id ? (
              <li key={p.id}>
                <PlanEditor
                  clientId={clientId}
                  record={record}
                  myDisciplines={myDisciplines}
                  library={library}
                  initial={p}
                  onDone={done}
                />
              </li>
            ) : (
              <li
                key={p.id}
                className="shadow-card flex flex-col gap-2 rounded-xl bg-white p-4 text-sm"
                style={{ opacity: p.ended_at ? 0.7 : 1 }}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-semibold">{p.title}</span>
                  <span
                    className={`rounded px-2 py-0.5 text-xs font-semibold ${p.ended_at ? "bg-[#f1f3f6] text-[#33475a]" : "bg-[#e8f4ee] text-[#1f5139]"}`}
                  >
                    {p.ended_at
                      ? `Terminado a ${day(p.ended_at)}`
                      : "No portal do utente"}
                  </span>
                </div>
                <span className="text-muted text-xs">
                  {disciplineNames[p.discipline_id] ?? p.discipline_id} ·{" "}
                  {p.author} · atualizado a {day(p.updated_at)}
                </span>
                <ol className="flex list-decimal flex-col gap-1 pl-5">
                  {p.items.map((i, k) => (
                    <li key={i.id ?? k}>
                      <span className="font-semibold">{i.name}</span>
                      {doseText(i) ? ` — ${doseText(i)}` : ""}
                    </li>
                  ))}
                </ol>
                {p.notes ? (
                  <p className="whitespace-pre-wrap">{p.notes}</p>
                ) : null}
                {canWrite && !p.ended_at && mine.has(p.discipline_id) ? (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className={btn}
                      onClick={() => {
                        setNotice(null);
                        setEditing(p.id);
                      }}
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      className={btn}
                      disabled={pending}
                      onClick={() =>
                        start(async () => {
                          const r = await endExercisePlan(p.id);
                          setNotice({ ok: r.ok, text: r.message });
                        })
                      }
                    >
                      Terminar plano
                    </button>
                  </div>
                ) : null}
              </li>
            ),
          )}
        </ul>
      ) : (
        <p className="text-muted text-sm">Sem planos de exercícios.</p>
      )}
    </section>
  );
}

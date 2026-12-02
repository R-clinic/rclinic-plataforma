"use client";

import { btnPrimary, btnSmall, card, field } from "./styles";
import { useState } from "react";
import {
  addToTeam,
  closeEpisode,
  reopenEpisode,
  openEpisode,
  setAuthorization,
} from "@/app/(equipa)/clientes/[id]/clinica/actions";
import {
  CLOSE_REASON_LABEL,
  type CloseReason,
  type ClinicalEntry,
  type ClinicalEpisode,
} from "@/lib/clinical/types";
import { formatDateKey } from "@/lib/time/format";
import { useAct, Msg } from "./RecordUi";
import { CurrentPlan } from "./RecordPlan";

export function EpisodeCard({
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
    <section
      aria-label={`Acompanhamento: ${ep.title}`}
      className={`${card} flex flex-col gap-3 p-5 text-sm sm:p-6`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-[11px] font-bold tracking-[0.1em] text-[#5b6b7a] uppercase">
          {ep.discipline}
          {ep.restricted ? " (reservada)" : ""} · desde{" "}
          {formatDateKey(ep.opened_on)}
        </span>
        <span
          className={`rounded px-2 py-0.5 text-xs font-semibold ${open ? "bg-[#e8f4ee] text-[#1f5139]" : "bg-[#f1f3f6] text-[#33475a]"}`}
        >
          {open
            ? "Em acompanhamento"
            : `${ep.close_reason === "discharge" || !ep.close_reason ? "Alta" : "Terminado"} a ${formatDateKey(ep.closed_on!)}`}
        </span>
      </div>
      <CurrentPlan entries={entries} ep={ep} />
      <span className="text-muted text-[13px]">
        Equipa: {ep.team.map((t) => t.name).join(", ")}
      </span>
      {!open && ep.close_reason && ep.close_reason !== "discharge" ? (
        <p>{CLOSE_REASON_LABEL[ep.close_reason]}</p>
      ) : null}
      {ep.close_note ? <p>Nota: {ep.close_note}</p> : null}
      {!open && canWrite ? (
        <button
          type="button"
          className={`${btnSmall} self-start`}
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
            className={btnSmall}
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
              className={btnSmall}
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
              className="rounded-xl border-0 bg-[#f6f5f1] p-3 font-normal shadow-[inset_0_0_0_1px_#e6e2d9]"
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
              className={btnSmall}
              onClick={() => setClosing(false)}
            >
              Cancelar
            </button>
          </div>
        </form>
      ) : null}
      <Msg msg={msg} />
    </section>
  );
}

export function NewEpisode({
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
        <button type="button" className={btnSmall} onClick={() => onDone("")}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

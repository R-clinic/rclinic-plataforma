"use client";

import { useId, useState, useTransition } from "react";
import {
  createBlocks,
  deleteBlock,
  updateBlock,
} from "@/app/(equipa)/agenda/block-actions";
import {
  BLOCK_KIND_LABELS,
  BLOCK_KINDS,
  BLOCK_NOTE_MAX,
  type BlockKind,
} from "@/lib/agenda/blocks";
import {
  FREQUENCY_LABEL,
  seriesDates,
  type Frequency,
} from "@/lib/agenda/series";
import type { AgendaBlock } from "@/lib/agenda/types";
import { formatDateKey } from "@/lib/time/format";
import { addDays, minutesToTime } from "@/lib/time/lisbon";

const input =
  "h-11 w-full rounded-xl border-0 bg-[#f6f5f1] px-3 shadow-[inset_0_0_0_1px_#e6e2d9] outline-none focus:ring-4 focus:ring-[#083050]/20";
const labelCls = "flex flex-col gap-1 text-sm font-semibold text-[#0b1f33]";

export type BlockDialogMode =
  | { kind: "new"; dateKey: string; time: string; staffId?: string }
  | { kind: "edit"; block: AgendaBlock };

/**
 * Bloquear tempo na agenda (reunião, tempo pessoal, almoço, formação…): o
 * portal deixa de oferecer essas horas e a equipa só marca por cima depois de
 * confirmar. A nota só a vê o próprio e o administrador.
 */
export function BlockDialog({
  mode,
  staff,
  onClose,
  onSaved,
}: {
  mode: BlockDialogMode;
  /** Profissionais cuja agenda esta pessoa pode bloquear. */
  staff: { id: string; name: string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const uid = useId();
  const editing = mode.kind === "edit" ? mode.block : null;
  const startTime = editing
    ? minutesToTime(editing.realStartMin ?? editing.startMin)
    : mode.kind === "new"
      ? mode.time
      : "09:00";
  const [staffId, setStaffId] = useState(
    editing?.staffId ??
      (mode.kind === "new" && staff.some((s) => s.id === mode.staffId)
        ? mode.staffId!
        : (staff[0]?.id ?? "")),
  );
  const [kind, setKind] = useState<BlockKind>(editing?.blockKind ?? "meeting");
  const [dateKey, setDateKey] = useState(
    editing?.dateKey ?? (mode.kind === "new" ? mode.dateKey : ""),
  );
  const [start, setStart] = useState(startTime);
  const [end, setEnd] = useState(
    editing
      ? minutesToTime(editing.realEndMin ?? editing.endMin)
      : plusHour(startTime),
  );
  const [note, setNote] = useState(editing?.note ?? "");
  const [repeat, setRepeat] = useState(false);
  const [frequency, setFrequency] = useState<Frequency>("weekly");
  const [until, setUntil] = useState(() =>
    addDays(mode.kind === "new" ? mode.dateKey : dateKey, 28),
  );
  const [error, setError] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<{
    created: number;
    failed: string[];
  } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, start_] = useTransition();

  const dates = repeat && dateKey ? seriesDates(dateKey, frequency, until) : [];
  const title = editing ? "Tempo bloqueado" : "Bloquear tempo";

  function save() {
    setError(null);
    const payload = {
      staffId,
      dateKey,
      start,
      end,
      kind,
      note,
      repeat: repeat ? frequency : "none",
      until,
    };
    start_(async () => {
      const r = editing
        ? await updateBlock(editing.id, payload)
        : await createBlocks(payload);
      if (!r.ok) setError(r.message);
      else if (r.failed.length) setSkipped(r);
      else onSaved();
    });
  }

  function remove(following: boolean) {
    if (!editing) return;
    setError(null);
    start_(async () => {
      const r = await deleteBlock(editing.id, following);
      if (!r.ok) setError(r.message);
      else onSaved();
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#0b1f33]/45 px-4 py-8"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${uid}-title`}
        className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl"
        onKeyDown={(e) => e.key === "Escape" && onClose()}
      >
        <div className="flex items-center justify-between border-b border-[#ece9e2] px-6 py-4">
          <h2 id={`${uid}-title`} className="text-xl font-semibold">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex size-11 items-center justify-center rounded-xl bg-[#f1f3f6]"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#0b1f33"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {skipped ? (
          <div
            className="flex flex-col gap-3 px-6 py-5"
            data-testid="block-result"
          >
            <p
              role="status"
              className="rounded-xl bg-[#e8f4ee] p-3 text-sm text-[#1f5139]"
            >
              Ficaram bloqueados {skipped.created} dias.
            </p>
            <p className="text-sm font-semibold">
              Não deu para bloquear (o profissional está ausente):
            </p>
            <ul className="text-sm">
              {skipped.failed.map((d) => (
                <li key={d}>{formatDateKey(d)}</li>
              ))}
            </ul>
            <button
              type="button"
              onClick={onSaved}
              className="h-11 self-end rounded-xl bg-[#083050] px-5 font-semibold text-white"
            >
              Fechar
            </button>
          </div>
        ) : (
          <form
            className="flex flex-col gap-4 px-6 py-5"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <p className="text-sm text-[#4a5b6b]">
              As marcações online deixam de usar estas horas. A equipa só marca
              por cima depois de confirmar.
            </p>

            {staff.length > 1 ? (
              <label htmlFor={`${uid}-s`} className={labelCls}>
                Profissional
                <select
                  id={`${uid}-s`}
                  className={input}
                  value={staffId}
                  onChange={(e) => setStaffId(e.target.value)}
                >
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p className="text-sm">
                <span className="font-semibold">Profissional:</span>{" "}
                {staff.find((s) => s.id === staffId)?.name ?? "—"}
              </p>
            )}

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-semibold">Tipo</legend>
              <div className="flex flex-wrap gap-2">
                {BLOCK_KINDS.map((k) => (
                  <label
                    key={k}
                    className={`flex h-10 cursor-pointer items-center gap-2 rounded-xl px-3 text-sm ${kind === k ? "bg-[#e9eff5] font-semibold" : "bg-[#f6f5f1]"}`}
                  >
                    <input
                      type="radio"
                      name={`${uid}-kind`}
                      value={k}
                      checked={kind === k}
                      onChange={() => setKind(k)}
                      className="size-4"
                    />
                    {BLOCK_KIND_LABELS[k]}
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_auto]">
              <label htmlFor={`${uid}-d`} className={labelCls}>
                Dia
                <input
                  id={`${uid}-d`}
                  type="date"
                  className={input}
                  value={dateKey}
                  onChange={(e) => setDateKey(e.target.value)}
                  required
                />
              </label>
              <label htmlFor={`${uid}-a`} className={labelCls}>
                Das
                <input
                  id={`${uid}-a`}
                  type="time"
                  step={300}
                  className={input}
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                  required
                />
              </label>
              <label htmlFor={`${uid}-b`} className={labelCls}>
                Às
                <input
                  id={`${uid}-b`}
                  type="time"
                  step={300}
                  className={input}
                  value={end}
                  onChange={(e) => setEnd(e.target.value)}
                  required
                />
              </label>
            </div>

            <label htmlFor={`${uid}-n`} className={labelCls}>
              Nota (opcional)
              <input
                id={`${uid}-n`}
                className={input}
                value={note}
                maxLength={BLOCK_NOTE_MAX}
                onChange={(e) => setNote(e.target.value)}
              />
              <span className="text-xs font-normal text-[#5b6b7a]">
                Só o profissional e o administrador veem a nota. Os colegas veem
                apenas o tipo.
              </span>
            </label>

            {!editing ? (
              <div className="flex flex-col gap-2">
                <label className="flex items-center gap-2 text-sm font-semibold">
                  <input
                    type="checkbox"
                    checked={repeat}
                    onChange={(e) => setRepeat(e.target.checked)}
                    className="size-4"
                  />
                  Repetir
                </label>
                {repeat ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label htmlFor={`${uid}-f`} className={labelCls}>
                      Frequência
                      <select
                        id={`${uid}-f`}
                        className={input}
                        value={frequency}
                        onChange={(e) =>
                          setFrequency(e.target.value as Frequency)
                        }
                      >
                        {(Object.keys(FREQUENCY_LABEL) as Frequency[]).map(
                          (f) => (
                            <option key={f} value={f}>
                              {FREQUENCY_LABEL[f]}
                            </option>
                          ),
                        )}
                      </select>
                    </label>
                    <label htmlFor={`${uid}-u`} className={labelCls}>
                      Até
                      <input
                        id={`${uid}-u`}
                        type="date"
                        className={input}
                        value={until}
                        onChange={(e) => setUntil(e.target.value)}
                      />
                    </label>
                    <p className="text-sm text-[#4a5b6b] sm:col-span-2">
                      {dates.length > 1
                        ? `${dates.length} dias, de ${formatDateKey(dates[0])} a ${formatDateKey(dates[dates.length - 1])}.`
                        : "Escolhe um dia «até» depois do primeiro."}
                    </p>
                  </div>
                ) : null}
              </div>
            ) : null}

            {error ? (
              <p
                role="alert"
                className="rounded-xl bg-[#fdecec] p-3 text-sm text-[#8a1c1c]"
              >
                {error}
              </p>
            ) : null}

            {confirmDelete && editing ? (
              <div className="flex flex-col gap-2 rounded-xl bg-[#fff4e0] p-3 text-sm text-[#5c3a00]">
                <p className="font-semibold">Apagar este tempo bloqueado?</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="h-10 rounded-[10px] bg-white px-3 font-semibold text-[#083050]"
                    onClick={() => setConfirmDelete(false)}
                  >
                    Não
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    className="h-10 rounded-[10px] bg-[#a3261b] px-3 font-semibold text-white"
                    onClick={() => remove(false)}
                  >
                    Sim, apagar
                  </button>
                  {editing.seriesId ? (
                    <button
                      type="button"
                      disabled={pending}
                      className="h-10 rounded-[10px] bg-[#a3261b] px-3 font-semibold text-white"
                      onClick={() => remove(true)}
                    >
                      Apagar este e os seguintes
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2">
              {editing && !confirmDelete ? (
                <button
                  type="button"
                  className="h-11 rounded-xl px-3 font-semibold text-[#a3261b]"
                  onClick={() => setConfirmDelete(true)}
                >
                  Apagar…
                </button>
              ) : (
                <span />
              )}
              <button
                type="submit"
                disabled={pending || !staffId || (repeat && dates.length < 2)}
                className="h-11 rounded-xl bg-[#083050] px-5 font-semibold text-white disabled:opacity-60"
              >
                {editing
                  ? "Guardar"
                  : repeat && dates.length > 1
                    ? `Bloquear ${dates.length} dias`
                    : "Bloquear"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

function plusHour(time: string): string {
  const [h, m] = time.split(":").map(Number);
  return minutesToTime(Math.min(h * 60 + m + 60, 23 * 60 + 55));
}

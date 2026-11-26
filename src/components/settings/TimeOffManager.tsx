"use client";

import { useState } from "react";
import {
  addTimeOff,
  removeTimeOff,
} from "@/app/(equipa)/definicoes/equipa/actions";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "./useSave";

const fmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const fmtDay = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  weekday: "short",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/** "dd/mm/aaaa a dd/mm/aaaa" para dias inteiros; com horas se for parte do dia. */
function describe(from: string, to: string) {
  const f = new Date(from);
  const t = new Date(to);
  const midnight = (d: Date) => fmt.format(d).endsWith("00:00");
  if (midnight(f) && midnight(t)) {
    const last = new Date(t.getTime() - 3600_000); // dentro do último dia
    const a = fmtDay.format(f);
    const b = fmtDay.format(last);
    return a === b ? `${a} (dia inteiro)` : `${a} a ${b}`;
  }
  return `${fmt.format(f)} → ${fmt.format(t)}`;
}

export function TimeOffManager({
  staffId,
  items,
  today,
}: {
  staffId: string;
  items: { id: string; from: string; to: string; reason: string }[];
  today: string;
}) {
  const [form, setForm] = useState({
    fromDay: today,
    toDay: today,
    partial: false,
    fromTime: "09:00",
    toTime: "13:00",
    reason: "",
  });
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const { msg, pending, run } = useSave();

  return (
    <div className="flex flex-col gap-4">
      {items.length ? (
        <ul aria-label="Ausências marcadas" className="flex flex-col gap-2">
          {items.map((t) => (
            <li
              key={t.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e3e7ec] px-3 py-2 text-sm"
            >
              <span>
                <strong>{t.reason}</strong> · {describe(t.from, t.to)}
              </span>
              {confirmId === t.id ? (
                <span className="flex gap-2">
                  <button
                    type="button"
                    disabled={pending}
                    className="h-9 rounded-lg bg-[#9b1c1c] px-3 font-semibold text-white"
                    onClick={() => {
                      setConfirmId(null);
                      run(() => removeTimeOff(staffId, t.id));
                    }}
                  >
                    Sim, apagar
                  </button>
                  <button
                    type="button"
                    className={btnSecondary}
                    onClick={() => setConfirmId(null)}
                  >
                    Não
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  className={btnSecondary}
                  onClick={() => setConfirmId(t.id)}
                >
                  Apagar
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted text-sm">Sem ausências marcadas.</p>
      )}

      <form
        className="flex flex-col gap-3 rounded-xl bg-[#f6f7f9] p-4"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            const r = await addTimeOff(staffId, {
              fromDay: form.fromDay,
              toDay: form.toDay,
              fromTime: form.partial ? form.fromTime : "",
              toTime: form.partial ? form.toTime : "",
              reason: form.reason,
            });
            if (r.ok) setForm((f) => ({ ...f, reason: "" }));
            return r;
          });
        }}
      >
        <span className="font-semibold">Nova ausência</span>
        <div className="flex flex-wrap items-end gap-3 text-sm">
          <label className="flex flex-col gap-1">
            De
            <input
              type="date"
              className={inputCls}
              value={form.fromDay}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  fromDay: e.target.value,
                  toDay: f.toDay < e.target.value ? e.target.value : f.toDay,
                }))
              }
            />
          </label>
          <label className="flex flex-col gap-1">
            Até
            <input
              type="date"
              className={inputCls}
              min={form.fromDay}
              value={form.toDay}
              onChange={(e) =>
                setForm((f) => ({ ...f, toDay: e.target.value }))
              }
            />
          </label>
          <label className="flex h-11 items-center gap-2">
            <input
              type="checkbox"
              checked={form.partial}
              onChange={(e) =>
                setForm((f) => ({ ...f, partial: e.target.checked }))
              }
            />
            Só parte do dia
          </label>
          {form.partial ? (
            <>
              <label className="flex flex-col gap-1">
                Das
                <input
                  type="time"
                  className={inputCls}
                  value={form.fromTime}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, fromTime: e.target.value }))
                  }
                />
              </label>
              <label className="flex flex-col gap-1">
                Às
                <input
                  type="time"
                  className={inputCls}
                  value={form.toTime}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, toTime: e.target.value }))
                  }
                />
              </label>
            </>
          ) : null}
          <label className="flex min-w-[12rem] flex-1 flex-col gap-1">
            Motivo
            <input
              className={inputCls}
              placeholder="Férias, formação…"
              maxLength={120}
              value={form.reason}
              onChange={(e) =>
                setForm((f) => ({ ...f, reason: e.target.value }))
              }
            />
          </label>
        </div>
        <p className="text-muted text-xs">
          O motivo aparece na agenda da equipa. Não escrevas motivos de saúde.
        </p>
        <SaveMessage msg={msg} testId="timeoff-result" />
        <button
          type="submit"
          disabled={pending}
          className={`${btnPrimary} self-start`}
        >
          Marcar ausência
        </button>
      </form>
    </div>
  );
}

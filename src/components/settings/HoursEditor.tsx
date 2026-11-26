"use client";

import { useState } from "react";
import { saveWorkingHours } from "@/app/(equipa)/definicoes/equipa/actions";
import {
  MAX_INTERVALS_PER_DAY,
  WEEKDAYS,
  weeklyTotalMinutes,
  type HoursInterval,
} from "@/lib/settings/hours";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "./useSave";

type Slot = { start: string; end: string };

export function HoursEditor({
  staffId,
  initial,
}: {
  staffId: string;
  initial: HoursInterval[];
}) {
  const [days, setDays] = useState<Record<number, Slot[]>>(() => {
    const d: Record<number, Slot[]> = {};
    for (const w of WEEKDAYS) d[w.n] = [];
    for (const h of initial) d[h.weekday].push({ start: h.start, end: h.end });
    return d;
  });
  const { msg, pending, run, clear } = useSave();

  const update = (n: number, slots: Slot[]) => {
    clear();
    setDays((d) => ({ ...d, [n]: slots }));
  };
  const all: HoursInterval[] = WEEKDAYS.flatMap((w) =>
    days[w.n].map((s) => ({ weekday: w.n, ...s })),
  );
  const total = weeklyTotalMinutes(
    all.filter((h) => h.start < h.end && h.start && h.end),
  );

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col divide-y divide-[#e3e7ec]">
        {WEEKDAYS.map((w) => (
          <li
            key={w.n}
            className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5"
            aria-label={w.label}
          >
            <span className="w-20 font-semibold">{w.label}</span>
            {days[w.n].length === 0 ? (
              <span className="text-muted text-sm">Não trabalha</span>
            ) : null}
            {days[w.n].map((s, i) => (
              <span key={i} className="flex items-center gap-1.5">
                <input
                  type="time"
                  step={900}
                  aria-label={`${w.label}, início do período ${i + 1}`}
                  className={`${inputCls} w-[7.5rem]`}
                  value={s.start}
                  onChange={(e) =>
                    update(
                      w.n,
                      days[w.n].map((x, j) =>
                        j === i ? { ...x, start: e.target.value } : x,
                      ),
                    )
                  }
                />
                –
                <input
                  type="time"
                  step={900}
                  aria-label={`${w.label}, fim do período ${i + 1}`}
                  className={`${inputCls} w-[7.5rem]`}
                  value={s.end}
                  onChange={(e) =>
                    update(
                      w.n,
                      days[w.n].map((x, j) =>
                        j === i ? { ...x, end: e.target.value } : x,
                      ),
                    )
                  }
                />
                <button
                  type="button"
                  aria-label={`Tirar ${w.label}, período ${i + 1}`}
                  onClick={() =>
                    update(
                      w.n,
                      days[w.n].filter((_, j) => j !== i),
                    )
                  }
                  className="flex size-10 items-center justify-center rounded-lg text-lg text-[#9b1c1c]"
                >
                  ×
                </button>
              </span>
            ))}
            {days[w.n].length < MAX_INTERVALS_PER_DAY ? (
              <button
                type="button"
                className={btnSecondary}
                aria-label={`Acrescentar período a ${w.label}`}
                onClick={() => {
                  const last = days[w.n].at(-1);
                  update(w.n, [
                    ...days[w.n],
                    last
                      ? {
                          start: last.end,
                          end: last.end < "19:00" ? "19:00" : "21:00",
                        }
                      : { start: "09:00", end: "13:00" },
                  ]);
                }}
              >
                + período
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={btnSecondary}
          onClick={() => {
            clear();
            setDays((d) => ({
              ...d,
              2: [...d[1]],
              3: [...d[1]],
              4: [...d[1]],
              5: [...d[1]],
            }));
          }}
        >
          Copiar segunda para terça–sexta
        </button>
        <span className="text-muted text-sm">
          Total: {Math.floor(total / 60)} h
          {total % 60 ? ` ${total % 60} min` : ""} por semana
        </span>
      </div>
      <SaveMessage msg={msg} testId="hours-result" />
      <button
        type="button"
        disabled={pending}
        className={`${btnPrimary} self-start`}
        onClick={() => run(() => saveWorkingHours(staffId, all))}
      >
        Guardar horário
      </button>
    </div>
  );
}

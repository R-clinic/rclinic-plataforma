"use client";

import { useState, useTransition } from "react";
import {
  addClosure,
  removeClosure,
} from "@/app/(equipa)/definicoes/catalog-actions";
import { formatLongDate } from "@/lib/time/lisbon";
import { btnPrimary, btnSecondary, inputCls } from "./useSave";

export function ClosuresManager({
  items,
  today,
}: {
  items: { day: string; reason: string }[];
  today: string;
}) {
  const [day, setDay] = useState("");
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{
    ok: boolean;
    text: string;
    bookings?: number;
  } | null>(null);
  const [confirmDay, setConfirmDay] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function add(confirmed = false) {
    setMsg(null);
    startTransition(async () => {
      const r = await addClosure({ day, reason, confirmed });
      setMsg({ ok: r.ok, text: r.message, bookings: r.bookings });
      if (r.ok) {
        setDay("");
        setReason("");
      }
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {items.length ? (
        <ul aria-label="Dias fechados" className="flex flex-col gap-2">
          {items.map((c) => (
            <li
              key={c.day}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e3e7ec] px-3 py-2 text-sm"
            >
              <span>
                <strong className="capitalize">{formatLongDate(c.day)}</strong>{" "}
                · {c.reason}
              </span>
              {confirmDay === c.day ? (
                <span className="flex gap-2">
                  <button
                    type="button"
                    disabled={pending}
                    className="h-9 rounded-lg bg-[#083050] px-3 font-semibold text-white"
                    onClick={() => {
                      setConfirmDay(null);
                      startTransition(async () => {
                        const r = await removeClosure(c.day);
                        setMsg({ ok: r.ok, text: r.message });
                      });
                    }}
                  >
                    Sim, reabrir
                  </button>
                  <button
                    type="button"
                    className={btnSecondary}
                    onClick={() => setConfirmDay(null)}
                  >
                    Não
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  className={btnSecondary}
                  onClick={() => setConfirmDay(c.day)}
                >
                  Reabrir
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted text-sm">
          Nenhum dia fechado daqui para a frente.
        </p>
      )}

      <form
        className="flex flex-col gap-3 rounded-xl bg-[#f6f7f9] p-4"
        onSubmit={(e) => {
          e.preventDefault();
          add(false);
        }}
      >
        <span className="font-semibold">Fechar um dia</span>
        <div className="flex flex-wrap items-end gap-3 text-sm">
          <label className="flex flex-col gap-1">
            Dia
            <input
              type="date"
              min={today}
              className={inputCls}
              value={day}
              onChange={(e) => {
                setMsg(null);
                setDay(e.target.value);
              }}
            />
          </label>
          <label className="flex min-w-[12rem] flex-1 flex-col gap-1">
            Motivo
            <input
              className={inputCls}
              placeholder="Natal, feriado municipal…"
              maxLength={120}
              value={reason}
              onChange={(e) => {
                setMsg(null);
                setReason(e.target.value);
              }}
            />
          </label>
        </div>
        <p className="text-muted text-xs">
          Nesse dia não se podem fazer marcações. Os feriados não são
          acrescentados sozinhos: escolhe tu os dias em que a clínica fecha.
        </p>
        {msg ? (
          <div
            role={msg.ok ? "status" : "alert"}
            data-testid="closure-result"
            className={`flex flex-col gap-2 rounded-xl p-3 text-sm ${msg.ok ? "bg-[#e8f4ee] text-[#1f5139]" : "bg-[#fdecec] text-[#8a1c1c]"}`}
          >
            {msg.text}
            {msg.bookings ? (
              <button
                type="button"
                disabled={pending}
                className="h-10 self-start rounded-lg bg-[#9b1c1c] px-3 font-semibold text-white"
                onClick={() => add(true)}
              >
                Fechar na mesma
              </button>
            ) : null}
          </div>
        ) : null}
        <button
          type="submit"
          disabled={pending}
          className={`${btnPrimary} self-start`}
        >
          Fechar dia
        </button>
      </form>
    </div>
  );
}

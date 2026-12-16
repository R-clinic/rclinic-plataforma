"use client";

import { useState, useTransition } from "react";
import {
  addClosure,
  addNationalHolidays,
  removeClosure,
  setAutoHolidays,
} from "@/app/(equipa)/definicoes/catalog-actions";
import { formatLongDate } from "@/lib/time/lisbon";
import { btnPrimary, btnSecondary, inputCls } from "./useSave";

export function ClosuresManager({
  items,
  today,
  autoHolidays,
}: {
  items: { day: string; reason: string; holiday: boolean }[];
  today: string;
  autoHolidays: boolean;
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

  const [holidayMsg, setHolidayMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 rounded-xl bg-[#f6f5f1] p-4">
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            className="mt-1 h-5 w-5"
            defaultChecked={autoHolidays}
            disabled={pending}
            onChange={(e) => {
              const on = e.target.checked;
              setHolidayMsg(null);
              startTransition(async () => {
                const r = await setAutoHolidays(on);
                setHolidayMsg({ ok: r.ok, text: r.message });
              });
            }}
          />
          <span>
            <span className="block font-semibold">
              Fechar sozinho nos feriados nacionais
            </span>
            <span className="text-muted block text-sm">
              Os 13 feriados obrigatórios (Ano Novo, Sexta-feira Santa, Páscoa,
              25 de Abril, 1 de Maio, Corpo de Deus, 10 de Junho, 15 de Agosto,
              5 de Outubro, 1 de Novembro, 1 e 8 de Dezembro, Natal) ficam
              fechados para este ano e o próximo. Se reabrires um, não volta a
              fechar. O Carnaval e o feriado municipal acrescentam-se em baixo.
            </span>
          </span>
        </label>
        <button
          type="button"
          disabled={pending}
          className={`${btnSecondary} self-start`}
          onClick={() => {
            setHolidayMsg(null);
            startTransition(async () => {
              const r = await addNationalHolidays();
              setHolidayMsg({ ok: r.ok, text: r.message });
            });
          }}
        >
          Fechar já os feriados nacionais
        </button>
        {holidayMsg ? (
          <p
            role={holidayMsg.ok ? "status" : "alert"}
            data-testid="holidays-result"
            className={`rounded-xl p-3 text-sm ${holidayMsg.ok ? "bg-[#e8f4ee] text-[#1f5139]" : "bg-[#fdecec] text-[#8a1c1c]"}`}
          >
            {holidayMsg.text}
          </p>
        ) : null}
      </div>

      {items.length ? (
        <ul aria-label="Dias fechados" className="flex flex-col gap-2">
          {items.map((c) => (
            <li
              key={c.day}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#ece9e2] px-3 py-2 text-sm"
            >
              <span>
                <strong className="capitalize">
                  {formatLongDate(c.day)}
                  {c.day.slice(0, 4) !== today.slice(0, 4)
                    ? ` de ${c.day.slice(0, 4)}`
                    : ""}
                </strong>{" "}
                · {c.reason}
                {c.holiday ? (
                  <span className="ml-2 rounded bg-[#ece9e2] px-1.5 py-0.5 text-xs font-semibold text-[#33475a]">
                    feriado nacional
                  </span>
                ) : null}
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
        className="flex flex-col gap-3 rounded-xl bg-[#f6f5f1] p-4"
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
          Nesse dia não se podem fazer marcações (e as aulas de Pilates são
          canceladas com reposição).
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

"use client";

import { LEAVE_COLORS, LEAVE_LABELS } from "@/lib/hr/leave";
import {
  daysBetween,
  monthOf,
  pickDay,
  shiftMonth,
  type RangePick,
  type YearDay,
  type YearLeave,
} from "@/lib/hr/year";
import { formatDateKey } from "@/lib/time/format";
import { formatLongDate, formatMonth } from "@/lib/time/lisbon";

const WEEK = ["S", "T", "Q", "Q", "S", "S", "D"];

function Month({
  monthKey,
  leaves,
  value,
  today,
  onPick,
  className,
}: {
  monthKey: string;
  leaves: YearLeave[];
  value: RangePick;
  today: string;
  onPick: (key: string) => void;
  className?: string;
}) {
  const m = monthOf(monthKey, leaves);
  const title = formatMonth(`${monthKey}-01`);
  return (
    <section
      aria-label={title}
      className={`rounded-2xl bg-white p-3 shadow-[0_1px_2px_rgba(8,48,80,0.06)] ${className ?? ""}`}
    >
      <h3 className="mb-1.5 text-center text-sm font-bold first-letter:uppercase">
        {title}
      </h3>
      <table className="w-full table-fixed border-collapse">
        <thead>
          <tr>
            {WEEK.map((w, k) => (
              <th
                key={k}
                className="pb-1 text-[11px] font-semibold text-[#5b6b7a]"
              >
                {w}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {m.weeks.map((week, wi) => (
            <tr key={wi}>
              {week.map((d, di) =>
                d ? (
                  <DayCell
                    key={d.key}
                    d={d}
                    value={value}
                    today={today}
                    onPick={onPick}
                  />
                ) : (
                  <td key={di} />
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function DayCell({
  d,
  value,
  today,
  onPick,
}: {
  d: YearDay;
  value: RangePick;
  today: string;
  onPick: (key: string) => void;
}) {
  const inRange = d.key >= value.from && d.key <= value.to;
  const edge = d.key === value.from || d.key === value.to;
  const mine = d.leaves[0];
  const pending = mine?.status === "pending";
  const already = mine
    ? ` · já tens ${LEAVE_LABELS[mine.kind]}${pending ? " (por aprovar)" : ""}`
    : "";
  // A faixa escolhida liga os dias (meia faixa no primeiro e no último).
  const band = inRange && value.from !== value.to;
  return (
    <td className="relative p-0 py-[2px]">
      {band ? (
        <span
          aria-hidden="true"
          className="absolute inset-y-[2px] bg-[#e3e9f0]"
          style={{
            left: d.key === value.from ? "50%" : 0,
            right: d.key === value.to ? "50%" : 0,
          }}
        />
      ) : null}
      <button
        type="button"
        aria-label={`${formatLongDate(d.key)}${already}`}
        aria-pressed={inRange}
        data-day={d.key}
        onClick={() => onPick(d.key)}
        className="relative mx-auto flex aspect-square w-full max-w-10 items-center justify-center rounded-full text-[13px] tabular-nums transition-colors hover:bg-[#eef1f5] focus-visible:ring-2 focus-visible:ring-[#083050] focus-visible:outline-none"
        style={{
          background: edge ? "#083050" : undefined,
          color: edge
            ? "#ffffff"
            : d.weekend && !inRange
              ? "#5b6b7a"
              : "#0b1f33",
          fontWeight: edge || inRange ? 700 : 400,
          boxShadow:
            d.key === today && !edge ? "inset 0 0 0 2px #c89d56" : undefined,
        }}
      >
        {d.day}
        {mine ? (
          <span
            aria-hidden="true"
            className="absolute bottom-[3px] left-1/2 size-[5px] -translate-x-1/2 rounded-full"
            style={{
              background: edge ? "#ffffff" : LEAVE_COLORS[mine.kind],
              opacity: pending ? 0.55 : 1,
            }}
          />
        ) : null}
      </button>
    </td>
  );
}

/**
 * Calendário para escolher as datas de um pedido: toca-se no primeiro dia e
 * depois no último. Mostra dois meses no computador e um no telemóvel, com os
 * pedidos que a pessoa já tem (ponto colorido).
 */
export function LeaveRangePicker({
  value,
  onChange,
  month,
  onMonth,
  leaves,
  today,
}: {
  value: RangePick;
  onChange: (v: RangePick) => void;
  month: string;
  onMonth: (m: string) => void;
  leaves: YearLeave[];
  today: string;
}) {
  const n = daysBetween(value.from, value.to);
  return (
    <div className="flex flex-col gap-2" data-testid="leave-picker">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label="Mês anterior"
          onClick={() => onMonth(shiftMonth(month, -1))}
          className="flex size-10 items-center justify-center rounded-full bg-white text-lg font-bold text-[#083050] shadow-[0_1px_2px_rgba(8,48,80,0.08)]"
        >
          ‹
        </button>
        <p
          className="text-center text-sm"
          aria-live="polite"
          data-testid="leave-picked"
        >
          {value.waiting ? (
            <>
              <strong>{formatDateKey(value.from)}</strong> · toca no último dia
              (ou envia já, se for só este)
            </>
          ) : (
            <>
              <strong>
                {formatDateKey(value.from)}
                {value.to !== value.from ? ` a ${formatDateKey(value.to)}` : ""}
              </strong>{" "}
              · {n} {n === 1 ? "dia" : "dias"}
            </>
          )}
        </p>
        <button
          type="button"
          aria-label="Mês seguinte"
          onClick={() => onMonth(shiftMonth(month, 1))}
          className="flex size-10 items-center justify-center rounded-full bg-white text-lg font-bold text-[#083050] shadow-[0_1px_2px_rgba(8,48,80,0.08)]"
        >
          ›
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Month
          monthKey={month}
          leaves={leaves}
          value={value}
          today={today}
          onPick={(k) => onChange(pickDay(value, k))}
        />
        <Month
          monthKey={shiftMonth(month, 1)}
          leaves={leaves}
          value={value}
          today={today}
          onPick={(k) => onChange(pickDay(value, k))}
          className="hidden sm:block"
        />
      </div>
      <p className="text-muted text-xs">
        Toca no primeiro dia e depois no último. O ponto colorido mostra os
        pedidos que já tens.
      </p>
    </div>
  );
}

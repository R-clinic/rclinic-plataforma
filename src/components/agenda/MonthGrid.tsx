"use client";

import type { AgendaAppointment, AgendaStaff } from "@/lib/agenda/types";
import { dayOfMonth, formatLongDate } from "@/lib/time/lisbon";

const WEEKDAYS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

export function MonthGrid({
  days,
  monthPrefix,
  todayKey,
  staff,
  appointments,
  closures,
  onPickDay,
}: {
  days: string[];
  monthPrefix: string;
  todayKey: string;
  staff: AgendaStaff[];
  appointments: AgendaAppointment[];
  closures: Map<string, string>;
  onPickDay: (day: string) => void;
}) {
  const byDay = new Map<string, Map<string, number>>();
  for (const a of appointments) {
    const m = byDay.get(a.dateKey) ?? new Map<string, number>();
    m.set(a.staffId, (m.get(a.staffId) ?? 0) + 1);
    byDay.set(a.dateKey, m);
  }

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[840px]">
        <div className="grid grid-cols-7 border-b border-[#e3e7ec]">
          {WEEKDAYS.map((w) => (
            <div
              key={w}
              className="text-muted px-3 py-2.5 text-sm font-semibold"
            >
              {w}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {days.map((day) => {
            const counts = byDay.get(day);
            const total = counts
              ? [...counts.values()].reduce((a, b) => a + b, 0)
              : 0;
            const inMonth = day.startsWith(monthPrefix);
            const isToday = day === todayKey;
            const closed = closures.get(day);
            return (
              <button
                key={day}
                type="button"
                onClick={() => onPickDay(day)}
                aria-label={`${formatLongDate(day)}, ${total} marcações`}
                className="flex min-h-[112px] flex-col gap-1.5 border-r border-b border-[#edf0f3] p-2 text-left hover:bg-[#f6f8fb]"
                style={{
                  background: inMonth ? undefined : "#f6f7f9",
                  color: inMonth ? "#0b1f33" : "#7b8a98",
                }}
              >
                <span className="flex w-full items-center justify-between">
                  <span
                    className="flex size-7 items-center justify-center rounded-full text-sm font-bold"
                    style={
                      isToday
                        ? { background: "#083050", color: "#ffffff" }
                        : undefined
                    }
                  >
                    {dayOfMonth(day)}
                  </span>
                  <span className="text-muted text-xs">
                    {closed ? "fechado" : total ? `${total} marc.` : ""}
                  </span>
                </span>
                <span className="flex flex-wrap gap-1">
                  {staff
                    .filter((s) => counts?.get(s.id))
                    .map((s) => (
                      <span
                        key={s.id}
                        className="flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-semibold text-[#0b1f33]"
                        style={{ background: s.tint }}
                      >
                        <span
                          aria-hidden="true"
                          className="size-1.5 rounded-full"
                          style={{ background: s.color }}
                        />
                        {s.name} {counts!.get(s.id)}
                      </span>
                    ))}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

import Link from "next/link";
import { tint } from "@/lib/color";
import {
  occupancyLabel,
  type AgendaColumn,
  type PilatesAgendaMode,
} from "@/lib/pilates/agenda";
import { minutesToTime } from "@/lib/time/lisbon";

const PX_PER_MIN = 1.1;

/**
 * Grelha da agenda do Pilates (só aulas). Cada aula mostra a hora, o nome e a ocupação
 * ("6/8"); carregar abre a aula. Sem nomes de alunos: estes veem-se na própria aula.
 */
export function PilatesAgendaGrid({
  columns,
  hours,
  mode,
  todayKey,
  nowMin,
}: {
  columns: AgendaColumn[];
  hours: { startMin: number; endMin: number };
  mode: PilatesAgendaMode;
  todayKey: string;
  nowMin: number;
}) {
  const height = (hours.endMin - hours.startMin) * PX_PER_MIN;
  const y = (m: number) => (m - hours.startMin) * PX_PER_MIN;
  const marks: number[] = [];
  for (let m = hours.startMin; m < hours.endMin; m += 60) marks.push(m);
  const showNow = nowMin >= hours.startMin && nowMin <= hours.endMin;

  return (
    <div
      className="shadow-card overflow-x-auto rounded-[22px] bg-white"
      data-testid="pilates-agenda"
    >
      <div
        className="grid min-w-[640px]"
        style={{
          gridTemplateColumns: `3.25rem repeat(${columns.length}, minmax(7.5rem, 1fr))`,
        }}
      >
        <div className="sticky left-0 z-10 bg-white" />
        {columns.map((c) => (
          <div
            key={c.key}
            className={`border-b-2 px-2 py-2.5 text-center text-[13px] font-bold first-letter:uppercase ${c.key === todayKey ? "border-[#c89d56] text-[#083050]" : "border-transparent text-[#0b1f33]"}`}
          >
            {c.label}
          </div>
        ))}

        <div
          className="sticky left-0 z-10 bg-white text-right text-[11px] text-[#5b6b7a]"
          style={{ height }}
          aria-hidden
        >
          {marks.map((m) => (
            <div
              key={m}
              className="absolute pr-1.5"
              style={{ top: y(m) - 6, width: "3.25rem" }}
            >
              {minutesToTime(m)}
            </div>
          ))}
        </div>
        {columns.map((c) => (
          <div
            key={c.key}
            role="group"
            aria-label={`Aulas: ${c.label}`}
            className="relative border-l border-[#ece9e2]"
            style={{
              height,
              backgroundImage:
                "linear-gradient(to bottom, #d9d2c4 2px, transparent 2px)",
              backgroundSize: `100% ${60 * PX_PER_MIN}px`,
            }}
          >
            {showNow && (mode !== "week" || c.key === todayKey) ? (
              <div
                aria-hidden
                className="absolute right-0 left-0 z-20 h-0.5 bg-[#c89d56]"
                style={{ top: y(nowMin) }}
              />
            ) : null}
            {c.items.map((s) => {
              const w = 100 / s.lanes;
              const full = !s.cancelled && s.booked >= s.capacity;
              return (
                <Link
                  key={s.id}
                  href={`/aulas/aula/${s.id}`}
                  data-testid="pilates-class"
                  className={`absolute overflow-hidden rounded-[10px] px-2 py-1 text-xs leading-tight no-underline shadow-[0_1px_2px_rgba(11,31,51,0.08)] hover:ring-2 hover:ring-[#083050]/30 ${s.cancelled ? "bg-[#f1f1ee] text-[#5b6b7a] line-through" : "text-[#0b1f33]"}`}
                  style={{
                    top: y(s.startMin) + 1,
                    height: Math.max(
                      (s.endMin - s.startMin) * PX_PER_MIN - 2,
                      22,
                    ),
                    left: `calc(${s.lane * w}% + 2px)`,
                    width: `calc(${w}% - 4px)`,
                    background: s.cancelled ? undefined : tint(s.color),
                    borderLeft: `3px solid ${s.cancelled ? "#c3ccd5" : s.color}`,
                  }}
                >
                  <span className="flex items-baseline justify-between gap-1">
                    <span className="truncate font-bold">
                      {minutesToTime(s.startMin)} {s.name}
                    </span>
                    <span
                      className={`flex-none rounded-full px-1.5 text-[11px] font-bold no-underline ${s.cancelled ? "" : full ? "bg-[#fdecec] text-[#8a1c1c]" : "bg-white/80 text-[#1f5139]"}`}
                    >
                      {occupancyLabel(s)}
                    </span>
                  </span>
                  <span className="block truncate text-[11px] text-[#4a5b6b]">
                    {mode === "staff"
                      ? s.room
                      : mode === "room"
                        ? s.instructor
                        : `${s.instructor} · ${s.room}`}
                  </span>
                </Link>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

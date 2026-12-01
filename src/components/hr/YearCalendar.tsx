import {
  LEAVE_COLORS,
  LEAVE_LABELS,
  LEAVE_SHORT,
  type LeaveKind,
} from "@/lib/hr/leave";
import { type YearDay, type YearMonth } from "@/lib/hr/year";

const MONTHS = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];
const WEEK = ["S", "T", "Q", "Q", "S", "S", "D"];

function describe(d: YearDay) {
  return d.leaves
    .map(
      (l) =>
        `${l.staffName} — ${LEAVE_LABELS[l.kind]}${l.status === "pending" ? " (por aprovar)" : ""}`,
    )
    .join("; ");
}

function Day({ d, today }: { d: YearDay; today: string }) {
  const first = d.leaves[0];
  const many = d.leaves.length;
  const color = first ? LEAVE_COLORS[first.kind] : undefined;
  const pending = first?.status === "pending";
  return (
    <td className="p-[1px]">
      <span
        title={first ? `${d.day}: ${describe(d)}` : undefined}
        aria-label={first ? `${d.day}: ${describe(d)}` : undefined}
        className="relative flex aspect-square items-center justify-center rounded-md text-[11px] tabular-nums"
        style={{
          background: first
            ? pending
              ? `repeating-linear-gradient(135deg, ${color}40 0 3px, #ffffff 3px 6px)`
              : color
            : d.weekend
              ? "#f3f1ec"
              : undefined,
          color: first && !pending ? "#ffffff" : "#33475a",
          fontWeight: first ? 700 : 400,
          boxShadow: d.key === today ? "inset 0 0 0 2px #c89d56" : undefined,
        }}
      >
        {d.day}
        {many > 1 ? (
          <span className="absolute -top-1 -right-1 flex size-3.5 items-center justify-center rounded-full bg-[#0b1f33] text-[9px] font-bold text-white">
            {many}
          </span>
        ) : null}
      </span>
    </td>
  );
}

/** Calendário do ano: os 12 meses, com as férias e ausências pintadas. */
export function YearCalendar({
  months,
  today,
}: {
  months: YearMonth[];
  today: string;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-4">
        {months.map((m, i) => (
          <section
            key={m.key}
            aria-label={MONTHS[i]}
            className="shadow-card rounded-2xl bg-white p-3"
          >
            <h3 className="mb-1.5 px-1 text-[13px] font-bold">{MONTHS[i]}</h3>
            <table className="w-full table-fixed border-collapse">
              <thead>
                <tr>
                  {WEEK.map((w, k) => (
                    <th
                      key={k}
                      className="pb-1 text-[10px] font-semibold text-[#5b6b7a]"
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
                        <Day key={d.key} d={d} today={today} />
                      ) : (
                        <td key={di} />
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
      </div>
      <ul
        aria-label="Legenda"
        className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#4a5b6b]"
      >
        {(Object.keys(LEAVE_SHORT) as LeaveKind[]).map((k) => (
          <li key={k} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-3 rounded-sm"
              style={{ background: LEAVE_COLORS[k] }}
            />
            {LEAVE_LABELS[k]}
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="size-3 rounded-sm"
            style={{
              background:
                "repeating-linear-gradient(135deg, #2f7d5b40 0 3px, #ffffff 3px 6px)",
            }}
          />
          Por aprovar
        </li>
        <li className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="flex size-3.5 items-center justify-center rounded-full bg-[#0b1f33] text-[9px] font-bold text-white"
          >
            2
          </span>
          Várias pessoas nesse dia
        </li>
      </ul>
    </div>
  );
}

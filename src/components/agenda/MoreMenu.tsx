"use client";

import type { AgendaAppointment } from "@/lib/agenda/types";
import {
  dayOfMonth,
  formatShortWeekday,
  minutesToTime,
} from "@/lib/time/lisbon";
import {
  menuItemClass,
  useFloatingMenu,
  type MenuAnchor,
} from "./useFloatingMenu";

const WIDTH = 260;

/** Lista das marcações que não cabiam na coluna (o botão «+N» da semana). */
export function MoreMenu({
  anchor,
  items,
  dotFor,
  onPick,
  onClose,
}: {
  anchor: MenuAnchor;
  items: AgendaAppointment[];
  dotFor: (a: AgendaAppointment) => string;
  /** Carregar numa marcação da lista: abre o menu rápido dela. */
  onPick: (a: AgendaAppointment, rect: DOMRect) => void;
  onClose: () => void;
}) {
  const { ref, style, onKeyDown } = useFloatingMenu(anchor, WIDTH, onClose);
  const first = items[0];
  const title = first
    ? `${formatShortWeekday(first.dateKey)} ${dayOfMonth(first.dateKey)}, ${minutesToTime(first.startMin)} · mais ${items.length}`
    : "";
  return (
    <div
      ref={ref}
      role="menu"
      aria-label={`Mais ${items.length} marcações`}
      data-testid="more-menu"
      onKeyDown={onKeyDown}
      className="fixed z-[60] rounded-2xl bg-white p-2 shadow-[0_1px_2px_rgba(8,48,80,0.06),0_14px_34px_rgba(8,48,80,0.14)]"
      style={style}
    >
      <p className="px-3 pt-1 pb-1.5 text-[11px] font-bold tracking-wide text-[#5b6b7a] uppercase">
        {title}
      </p>
      {items.map((a) => (
        <button
          key={a.id}
          type="button"
          role="menuitem"
          className={menuItemClass}
          onClick={(e) => onPick(a, e.currentTarget.getBoundingClientRect())}
        >
          <span
            aria-hidden="true"
            className="h-6 w-[3px] flex-none rounded-full"
            style={{ background: dotFor(a) }}
          />
          <span className="min-w-0 flex-1 truncate">
            <span className="text-[#33475a]">{minutesToTime(a.startMin)}</span>{" "}
            {a.clientName}
          </span>
          {a.specLabel ? (
            <span className="text-xs font-bold tracking-wide text-[#33475a]">
              {a.specLabel}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

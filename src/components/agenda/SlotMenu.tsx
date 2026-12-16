"use client";

import Link from "next/link";
import { formatDateKey } from "@/lib/time/format";
import { minutesToTime } from "@/lib/time/lisbon";
import {
  menuItemClass,
  useFloatingMenu,
  type MenuAnchor,
} from "./useFloatingMenu";

const WIDTH = 250;

/**
 * Menu ao carregar num espaço vazio da agenda (como no Zappy): colar a
 * marcação copiada/cortada, nova marcação ou pôr alguém na lista de espera.
 */
export function SlotMenu({
  anchor,
  dateKey,
  minute,
  who,
  clip,
  waitlistHref,
  onPaste,
  onNew,
  onClose,
}: {
  anchor: MenuAnchor;
  dateKey: string;
  minute: number;
  /** Profissional ou sala da coluna (vista do dia). */
  who?: string;
  /** Marcação "na mão" (copiada ou cortada), se houver. */
  clip: { mode: "copy" | "cut"; clientName: string } | null;
  waitlistHref: string;
  onPaste: () => void;
  onNew: () => void;
  onClose: () => void;
}) {
  const { ref, style, onKeyDown } = useFloatingMenu(anchor, WIDTH, onClose);
  const time = minutesToTime(minute);
  return (
    <div
      ref={ref}
      role="menu"
      aria-label={`Espaço livre às ${time}`}
      data-testid="slot-menu"
      onKeyDown={onKeyDown}
      className="shadow-card fixed z-[60] flex flex-col rounded-2xl bg-white p-1.5"
      style={style}
    >
      <p className="truncate px-3 pt-1.5 pb-1 text-xs text-[#5b6b7a]">
        {formatDateKey(dateKey)} · {time}
        {who ? ` · ${who}` : ""}
      </p>
      {clip ? (
        <>
          <button
            type="button"
            role="menuitem"
            className={`${menuItemClass} bg-[#fff4dd] text-[#5c3a00]`}
            onClick={onPaste}
          >
            <PasteIcon />
            <span className="min-w-0">
              <span className="block">Colar aqui</span>
              <span className="block truncate text-xs font-normal">
                {clip.mode === "copy" ? "Cópia de" : "Mudar"} {clip.clientName}
              </span>
            </span>
          </button>
          <hr className="my-1 border-[#ece9e2]" />
        </>
      ) : null}
      <button
        type="button"
        role="menuitem"
        className={menuItemClass}
        onClick={onNew}
      >
        <PlusIcon />
        Nova marcação
      </button>
      <Link
        href={waitlistHref}
        role="menuitem"
        className={`${menuItemClass} no-underline`}
      >
        <ListIcon />
        Pôr na lista de espera
      </Link>
    </div>
  );
}

const icon = "h-4 w-4 shrink-0";

function PasteIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={icon}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="8" y="2" width="8" height="4" rx="1" />
      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={icon}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function ListIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={icon}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />
    </svg>
  );
}

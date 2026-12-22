"use client";

import Link from "next/link";
import {
  menuItemClass,
  useFloatingMenu,
  type MenuAnchor,
} from "@/components/agenda/useFloatingMenu";
import { formatDateKey } from "@/lib/time/format";
import { minutesToTime } from "@/lib/time/lisbon";

const WIDTH = 260;

/** Menu da hora livre na agenda do Pilates: criar turma ou aula só nesse dia. */
export function PilatesSlotMenu({
  anchor,
  dateKey,
  minute,
  who,
  links,
  onClose,
}: {
  anchor: MenuAnchor;
  dateKey: string;
  minute: number;
  /** Instrutor ou estúdio da coluna (vista do dia). */
  who?: string;
  links: { template: string; single: string };
  onClose: () => void;
}) {
  const { ref, style, onKeyDown } = useFloatingMenu(anchor, WIDTH, onClose);
  const time = minutesToTime(minute);
  return (
    <div
      ref={ref}
      role="menu"
      aria-label={`Hora livre às ${time}`}
      data-testid="pilates-slot-menu"
      onKeyDown={onKeyDown}
      className="glass-menu fixed z-[60] flex flex-col rounded-2xl p-1.5"
      style={style}
    >
      <p className="truncate px-3 pt-1.5 pb-1 text-xs text-[#5b6b7a]">
        {formatDateKey(dateKey)} · {time}
        {who ? ` · ${who}` : ""}
      </p>
      <Link
        href={links.template}
        role="menuitem"
        className={`${menuItemClass} no-underline`}
      >
        <RepeatIcon />
        <span className="min-w-0">
          <span className="block">Criar turma aqui</span>
          <span className="block truncate text-xs font-normal text-[#5b6b7a]">
            Repete todas as semanas
          </span>
        </span>
      </Link>
      <Link
        href={links.single}
        role="menuitem"
        className={`${menuItemClass} no-underline`}
      >
        <PlusIcon />
        <span className="min-w-0">
          <span className="block">Aula só neste dia</span>
          <span className="block truncate text-xs font-normal text-[#5b6b7a]">
            Aula extra, não se repete
          </span>
        </span>
      </Link>
    </div>
  );
}

const icon = "h-4 w-4 shrink-0";

function RepeatIcon() {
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
      <path d="M17 2l4 4-4 4" />
      <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
      <path d="M7 22l-4-4 4-4" />
      <path d="M21 13v1a4 4 0 0 1-4 4H3" />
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

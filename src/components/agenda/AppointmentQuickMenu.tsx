"use client";

import Link from "next/link";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { setAppointmentStatus } from "@/app/(equipa)/agenda/actions";
import {
  STATUS_LABELS,
  type AgendaAppointment,
  type AppointmentStatus,
} from "@/lib/agenda/types";
import { minutesToTime } from "@/lib/time/lisbon";

const QUICK_STATUSES: AppointmentStatus[] = ["arrived", "completed", "no_show"];
const WIDTH = 240;

/**
 * Menu rápido ao carregar numa marcação (como no Zappy): mudar o estado,
 * ver a ficha, copiar/cortar e cancelar sem abrir a janela toda.
 */
export function AppointmentQuickMenu({
  appt,
  anchor,
  canManage,
  canViewClient,
  onOpen,
  onCancel,
  onCopy,
  onCut,
  onClose,
  onChanged,
}: {
  appt: AgendaAppointment;
  /** Onde está a marcação no ecrã (o menu abre-se junto dela). */
  anchor: DOMRect;
  canManage: boolean;
  canViewClient: boolean;
  onOpen: () => void;
  /** Abre a janela da marcação já na confirmação do cancelamento. */
  onCancel: () => void;
  onCopy: () => void;
  onCut: () => void;
  onClose: () => void;
  onChanged: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const cancelled =
    appt.status === "cancelled_on_time" || appt.status === "cancelled_late";

  // Junto da marcação, sempre dentro do ecrã (por baixo; se não couber, por cima).
  useLayoutEffect(() => {
    const h = ref.current?.offsetHeight ?? 0;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const left = Math.min(Math.max(8, anchor.left), vw - WIDTH - 8);
    const below = anchor.bottom + 6;
    const top = below + h <= vh - 8 ? below : Math.max(8, anchor.top - h - 6);
    setPos({ top, left });
  }, [anchor]);

  // O menu só fica visível depois de posicionado; só então recebe o foco.
  const placed = pos !== null;
  useEffect(() => {
    if (!placed) return;
    ref.current
      ?.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')
      ?.focus();
  }, [placed]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    // O navegador pode ainda estar a acabar de deslizar até à marcação
    // (telemóvel): só fecha com deslizes que comecem depois de o menu abrir.
    const openedAt = performance.now();
    const onScroll = (e: Event) => {
      if (performance.now() - openedAt < 300) return;
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [onClose]);

  function move(e: React.KeyboardEvent) {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const items = [
      ...(ref.current?.querySelectorAll<HTMLElement>(
        '[role="menuitem"]:not([disabled])',
      ) ?? []),
    ];
    const i = items.indexOf(document.activeElement as HTMLElement);
    const next =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? items.length - 1
          : e.key === "ArrowDown"
            ? (i + 1) % items.length
            : (i - 1 + items.length) % items.length;
    items[next]?.focus();
  }

  function changeStatus(status: AppointmentStatus) {
    setError(null);
    start(async () => {
      const r = await setAppointmentStatus(appt.id, status);
      if (!r.ok) setError(r.message);
      else {
        onChanged();
        onClose();
      }
    });
  }

  const item =
    "flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-semibold text-[#0b1f33] hover:bg-[#f1f4f8] focus-visible:bg-[#f1f4f8] focus-visible:outline-none disabled:cursor-default disabled:text-[#5b6b7a] disabled:hover:bg-transparent";

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={`Marcação de ${appt.clientName}`}
      onKeyDown={move}
      className="shadow-card fixed z-[60] flex flex-col rounded-2xl bg-white p-1.5"
      style={{
        width: WIDTH,
        top: pos?.top ?? anchor.bottom + 6,
        left: pos?.left ?? anchor.left,
        visibility: pos ? "visible" : "hidden",
      }}
    >
      <p className="truncate px-3 pt-1.5 pb-1 text-xs text-[#5b6b7a]">
        {minutesToTime(appt.startMin)} · {appt.clientName}
      </p>
      <button type="button" role="menuitem" className={item} onClick={onOpen}>
        Abrir marcação
      </button>
      {canManage && !cancelled ? (
        <>
          <hr className="my-1 border-[#ece9e2]" />
          {QUICK_STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              role="menuitem"
              className={item}
              disabled={pending || appt.status === s}
              onClick={() => changeStatus(s)}
            >
              <span aria-hidden="true" className="w-4 text-center">
                {appt.status === s ? "●" : ""}
              </span>
              {STATUS_LABELS[s]}
            </button>
          ))}
        </>
      ) : null}
      {canViewClient ? (
        <>
          <hr className="my-1 border-[#ece9e2]" />
          <Link
            href={`/clientes/${appt.clientId}`}
            role="menuitem"
            className={`${item} no-underline`}
          >
            Ver ficha do cliente
          </Link>
        </>
      ) : null}
      {canManage ? (
        <>
          <hr className="my-1 border-[#ece9e2]" />
          <button
            type="button"
            role="menuitem"
            className={item}
            onClick={onCopy}
          >
            Copiar
          </button>
          {!cancelled ? (
            <button
              type="button"
              role="menuitem"
              className={item}
              onClick={onCut}
            >
              Cortar
            </button>
          ) : null}
          {!cancelled ? (
            <button
              type="button"
              role="menuitem"
              className={`${item} text-[#a3261b]`}
              onClick={onCancel}
            >
              Cancelar marcação…
            </button>
          ) : null}
        </>
      ) : null}
      {error ? (
        <p role="alert" className="px-3 py-1.5 text-xs text-[#a3261b]">
          {error}
        </p>
      ) : null}
    </div>
  );
}

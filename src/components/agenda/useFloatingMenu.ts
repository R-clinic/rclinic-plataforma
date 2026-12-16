"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";

/** Retângulo onde o menu se encaixa (uma marcação, ou um ponto da grelha). */
export type MenuAnchor = Pick<DOMRect, "left" | "top" | "bottom">;

/**
 * Menus pequenos da agenda (marcação, espaço vazio): abrem junto do sítio onde
 * se carregou, sempre dentro do ecrã; fecham com Esc, ao carregar fora ou ao
 * deslizar; setas para cima/baixo mudam de opção.
 */
export function useFloatingMenu(
  anchor: MenuAnchor,
  width: number,
  onClose: () => void,
) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  // Por baixo; se não couber, por cima.
  useLayoutEffect(() => {
    const h = ref.current?.offsetHeight ?? 0;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const left = Math.min(Math.max(8, anchor.left), vw - width - 8);
    const below = anchor.bottom + 6;
    const top = below + h <= vh - 8 ? below : Math.max(8, anchor.top - h - 6);
    setPos({ top, left });
  }, [anchor, width]);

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
    // O navegador pode ainda estar a acabar de deslizar (telemóvel): só fecha
    // com deslizes que comecem depois de o menu abrir.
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

  function onKeyDown(e: ReactKeyboardEvent) {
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

  const style = {
    width,
    top: pos?.top ?? anchor.bottom + 6,
    left: pos?.left ?? anchor.left,
    visibility: pos ? ("visible" as const) : ("hidden" as const),
  };
  return { ref, style, onKeyDown };
}

export const menuItemClass =
  "flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-semibold text-[#0b1f33] hover:bg-[#f1f4f8] focus-visible:bg-[#f1f4f8] focus-visible:outline-none disabled:cursor-default disabled:text-[#5b6b7a] disabled:hover:bg-transparent";

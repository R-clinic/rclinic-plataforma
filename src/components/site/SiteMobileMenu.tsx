"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

type NavItem = { href: string; label: string; key: string };

/**
 * Menu do site no telemóvel: botão ☰ que abre um painel a deslizar da direita
 * com as páginas, «Área da equipa» e «Marcar online» (como na agenda).
 */
export function SiteMobileMenu({
  nav,
  current,
  teamHref,
  bookHref,
}: {
  nav: NavItem[];
  current: string;
  teamHref: string;
  bookHref: string;
}) {
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const close = () => setOpen(false);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-label="Menu"
        aria-expanded={open}
        aria-controls="site-drawer"
        data-testid="mobile-menu"
        onClick={() => setOpen(true)}
        className="text-brand flex size-11 flex-none items-center justify-center rounded-xl bg-[#f1f4f8]"
      >
        <svg
          aria-hidden="true"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>

      <div
        className={`fixed inset-0 z-[80] md:hidden ${open ? "" : "pointer-events-none"}`}
        aria-hidden={!open}
        inert={!open}
      >
        <div
          className={`glass-scrim absolute inset-0 transition-opacity duration-200 ${open ? "opacity-100" : "opacity-0"}`}
          onClick={close}
        />
        <div
          id="site-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          className={`glass-panel absolute inset-y-0 right-0 flex w-[300px] max-w-[85vw] flex-col transition-[transform,visibility] duration-200 ${open ? "visible translate-x-0" : "invisible translate-x-full"}`}
        >
          <div className="flex items-center justify-between px-5 pt-5 pb-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- SVG estático */}
            <img
              src="/brand/logo-horizontal.svg"
              alt=""
              width={378}
              height={142}
              className="h-8 w-auto"
            />
            <button
              ref={closeRef}
              type="button"
              aria-label="Fechar menu"
              onClick={() => {
                close();
                btnRef.current?.focus();
              }}
              className="text-brand flex size-10 items-center justify-center rounded-xl hover:bg-[#f1f4f8]"
            >
              <svg
                aria-hidden="true"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
          <nav
            aria-label="Principal"
            className="flex flex-1 flex-col gap-1 overflow-y-auto px-3"
          >
            {nav.map((n) => {
              const on = current === n.key;
              return (
                <Link
                  key={n.key}
                  href={n.href}
                  aria-current={on ? "page" : undefined}
                  onClick={close}
                  className={`flex min-h-12 items-center rounded-xl px-4 font-semibold ${
                    on
                      ? "text-brand bg-[#f1f4f8] shadow-[inset_3px_0_0_#c89d56]"
                      : "text-[#0b1f33] hover:bg-[#f6f5f1]"
                  }`}
                >
                  {n.label}
                </Link>
              );
            })}
          </nav>
          <div className="flex flex-col gap-2 p-4">
            <a
              href={bookHref}
              className="bg-brand flex h-12 items-center justify-center rounded-xl font-bold text-white"
            >
              Marcar online
            </a>
            <a
              href={teamHref}
              className="text-brand flex h-12 items-center justify-center rounded-xl bg-[#f1f4f8] font-semibold"
            >
              Área da equipa
            </a>
          </div>
        </div>
      </div>
    </>
  );
}

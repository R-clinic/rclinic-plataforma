"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { signOutAction } from "@/app/entrar/actions";
import { isCurrent, staffLinks } from "@/lib/nav";
import { siteHomeHref } from "@/lib/site/hosts";
import { ClientSearch } from "./ClientSearch";

type Me = { name: string; role: string; color: string; initials: string };

function Avatar({ me }: { me: Me }) {
  return (
    <span
      aria-hidden="true"
      className="flex size-8 flex-none items-center justify-center rounded-full text-xs font-bold tracking-wide text-white"
      style={{
        background: me.color,
        boxShadow: "0 0 0 2px #ffffff, 0 0 0 3.5px #c89d56",
      }}
    >
      {me.initials}
    </span>
  );
}

/** O logótipo leva ao site da clínica (a agenda está sempre no menu). */
function Logo() {
  return (
    <a
      href={siteHomeHref(process.env.NEXT_PUBLIC_SITE_URL)}
      aria-label="Rclinic — site da clínica"
      data-testid="staff-logo"
      className="flex-none"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- SVG estático */}
      <img
        src="/brand/logo-horizontal.svg"
        alt=""
        width={378}
        height={142}
        className="h-7 w-auto"
      />
    </a>
  );
}

const iconBtn =
  "flex size-11 items-center justify-center rounded-xl bg-[#f1f4f8] text-[#083050]";

/**
 * Topo da área da equipa. Computador: menu, procurar cliente e a pessoa.
 * Telemóvel/tablet: barra fina com o logótipo, a lupa e o ☰ (o menu desliza
 * da direita, com o nome e «Sair»), para a página começar logo em cima.
 */
export function StaffHeader({
  permissions,
  me,
}: {
  permissions: string[];
  me: Me;
}) {
  const path = usePathname();
  const links = staffLinks(permissions);
  const canSearch = permissions.includes("clients.view");
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);

  // Mudou de página: fecha o menu e a pesquisa do telemóvel.
  const [seenPath, setSeenPath] = useState(path);
  if (seenPath !== path) {
    setSeenPath(path);
    setMenu(false);
    setSearch(false);
  }

  useEffect(() => {
    if (!menu && !search) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setMenu(false);
      setSearch(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu, search]);

  useEffect(() => {
    if (menu) closeRef.current?.focus();
  }, [menu]);

  return (
    <header className="bg-white shadow-[0_1px_0_#ebe7de] print:hidden">
      {/* Computador */}
      <div className="hidden min-h-14 items-center gap-x-5 px-6 lg:flex">
        <Logo />
        <nav aria-label="Principal" className="flex min-w-0 flex-1 gap-x-1">
          {links.map((l) => {
            const on = isCurrent(path, l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={on ? "page" : undefined}
                className={`px-1.5 pt-4 pb-3.5 text-sm font-semibold tracking-[0.01em] whitespace-nowrap xl:px-2 ${
                  on
                    ? "text-brand border-accent border-b-2"
                    : "border-b-2 border-transparent text-[#5b6b7a] hover:text-[#083050]"
                }`}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>
        {canSearch ? <ClientSearch className="w-48 xl:w-60 2xl:w-80" /> : null}
        <div className="flex items-center gap-2">
          <Link
            href="/conta"
            aria-label="A minha conta"
            className="flex items-center gap-3 rounded-[10px] px-1 py-1 hover:bg-[#f6f5f1]"
          >
            <Avatar me={me} />
            <span className="hidden text-[13px] leading-tight xl:block">
              <strong className="block">{me.name}</strong>
              <span className="text-muted">{me.role}</span>
            </span>
          </Link>
          <form action={signOutAction}>
            <button
              type="submit"
              className="h-9 rounded-[10px] px-3 text-sm font-semibold text-[#4a5b6b] hover:bg-[#f6f5f1]"
            >
              Sair
            </button>
          </form>
        </div>
      </div>

      {/* Telemóvel e tablet */}
      <div className="flex h-14 items-center gap-2 px-3 lg:hidden">
        {search ? (
          <>
            <ClientSearch
              autoFocus
              className="min-w-0 flex-1"
              onDone={() => setSearch(false)}
            />
            <button
              type="button"
              onClick={() => setSearch(false)}
              className="h-10 flex-none rounded-xl px-3 text-sm font-semibold text-[#083050]"
            >
              Cancelar
            </button>
          </>
        ) : (
          <>
            <Logo />
            <span className="flex-1" />
            {canSearch ? (
              <button
                type="button"
                aria-label="Pesquisar cliente"
                data-testid="mobile-search"
                onClick={() => setSearch(true)}
                className={iconBtn}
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
                  <circle cx="11" cy="11" r="6.5" />
                  <path d="M16 16l4.5 4.5" />
                </svg>
              </button>
            ) : null}
            <button
              ref={menuBtnRef}
              type="button"
              aria-label="Menu"
              aria-expanded={menu}
              aria-controls="staff-drawer"
              data-testid="mobile-menu"
              onClick={() => setMenu(true)}
              className={iconBtn}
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
          </>
        )}
      </div>

      {/* Menu que desliza da direita */}
      <div
        className={`fixed inset-0 z-[80] lg:hidden ${menu ? "" : "pointer-events-none"}`}
        aria-hidden={!menu}
        inert={!menu}
      >
        <div
          className={`absolute inset-0 bg-[#0b1f33]/40 transition-opacity duration-200 ${menu ? "opacity-100" : "opacity-0"}`}
          onClick={() => setMenu(false)}
        />
        <div
          id="staff-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          className={`absolute inset-y-0 right-0 flex w-[300px] max-w-[85vw] flex-col bg-white shadow-2xl transition-transform duration-200 ${menu ? "translate-x-0" : "translate-x-full"}`}
        >
          <div className="flex items-center gap-3 px-5 pt-5 pb-3">
            <Link
              href="/conta"
              aria-label="A minha conta"
              className="flex min-w-0 flex-1 items-center gap-3"
            >
              <Avatar me={me} />
              <span className="min-w-0 text-[13px] leading-tight">
                <strong className="block truncate text-[15px]">
                  {me.name}
                </strong>
                <span className="text-muted">{me.role}</span>
              </span>
            </Link>
            <button
              ref={closeRef}
              type="button"
              aria-label="Fechar menu"
              onClick={() => {
                setMenu(false);
                menuBtnRef.current?.focus();
              }}
              className="flex size-10 items-center justify-center rounded-xl text-[#083050] hover:bg-[#f1f4f8]"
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
            {links.map((l) => {
              const on = isCurrent(path, l.href);
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  aria-current={on ? "page" : undefined}
                  onClick={() => setMenu(false)}
                  className={`flex min-h-12 items-center rounded-xl px-4 font-semibold ${
                    on
                      ? "bg-[#f1f4f8] text-[#083050] shadow-[inset_3px_0_0_#c89d56]"
                      : "text-[#0b1f33] hover:bg-[#f6f5f1]"
                  }`}
                >
                  {l.label}
                </Link>
              );
            })}
          </nav>
          <form action={signOutAction} className="p-4">
            <button
              type="submit"
              className="h-12 w-full rounded-xl bg-[#f1f4f8] font-semibold text-[#083050]"
            >
              Sair
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}

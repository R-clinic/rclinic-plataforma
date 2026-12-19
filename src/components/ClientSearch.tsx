"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import {
  quickSearchClients,
  type QuickClientHit,
} from "@/app/(equipa)/clientes/actions";
import {
  CLIENT_STATUS_LABELS,
  CLIENT_STATUS_STYLE,
  phoneForCsv,
} from "@/lib/clients/list";

/**
 * Procurar cliente no topo de todas as páginas (nome, telemóvel ou NIF): os
 * resultados aparecem enquanto se escreve e carregar num abre a ficha.
 * Enter sem escolher → lista de Clientes com a pesquisa.
 */
export function ClientSearch({
  autoFocus = false,
  onDone,
  className = "",
}: {
  autoFocus?: boolean;
  /** Depois de abrir uma ficha (o telemóvel fecha a pesquisa). */
  onDone?: () => void;
  className?: string;
}) {
  const router = useRouter();
  const uid = useId();
  const listId = `${uid}-results`;
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<QuickClientHit[]>([]);
  const [searched, setSearched] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    let stale = false;
    const t = setTimeout(() => {
      quickSearchClients(term).then((r) => {
        if (stale) return;
        setHits(r);
        setSearched(term);
        setActive(-1);
      });
    }, 220);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [q]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node))
        setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const term = q.trim();
  const ready = term.length >= 2 && searched === term;
  const show = open && term.length >= 2;
  const allHref = `/clientes?q=${encodeURIComponent(term)}`;

  function go(href: string) {
    setOpen(false);
    setQ("");
    setHits([]);
    setSearched("");
    inputRef.current?.blur();
    router.push(href);
    onDone?.();
  }

  return (
    <div ref={boxRef} className={`relative ${className}`}>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (term.length < 2) return;
          const hit = hits[active];
          go(hit ? `/clientes/${hit.id}` : allHref);
        }}
      >
        <label className="sr-only" htmlFor={`${uid}-q`}>
          Procurar cliente
        </label>
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-[18px] -translate-y-1/2 text-[#5b6b7a]"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <circle cx="11" cy="11" r="6.5" />
          <path d="M16 16l4.5 4.5" />
        </svg>
        <input
          ref={inputRef}
          id={`${uid}-q`}
          type="search"
          role="combobox"
          aria-expanded={show}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            show && active >= 0 ? `${listId}-${active}` : undefined
          }
          data-testid="client-search"
          autoComplete="off"
          placeholder="Cliente: nome, telemóvel ou NIF"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              return;
            }
            if (!ready || !hits.length) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              setActive((i) => (i + 1) % hits.length);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((i) => (i <= 0 ? hits.length - 1 : i - 1));
            }
          }}
          className="h-10 w-full rounded-xl border-0 bg-[#f6f5f1] pr-3 pl-9 text-sm shadow-[inset_0_0_0_1px_#e6e2d9] outline-none placeholder:text-[#5b6b7a] focus:bg-white focus:shadow-[inset_0_0_0_1.5px_#083050]"
        />
      </form>
      {show ? (
        <div
          className="absolute top-full right-0 z-[70] mt-2 w-full min-w-[300px] rounded-2xl bg-white p-1.5 shadow-[0_1px_2px_rgba(8,48,80,0.06),0_14px_34px_rgba(8,48,80,0.14)]"
          data-testid="client-search-results"
        >
          <ul id={listId} role="listbox" aria-label="Clientes encontrados">
            {hits.map((c, i) => (
              <li
                key={c.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                onPointerEnter={() => setActive(i)}
                onClick={() => go(`/clientes/${c.id}`)}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 ${i === active ? "bg-[#f1f4f8]" : ""}`}
              >
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-[#0b1f33]">
                    {c.name}
                  </span>
                  <span className="block truncate text-xs text-[#5b6b7a]">
                    {[
                      phoneForCsv(c.phone),
                      c.age != null ? `${c.age} anos` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "\u00a0"}
                  </span>
                </span>
                <span
                  className={`flex-none rounded-full px-2.5 py-0.5 text-xs font-semibold ${CLIENT_STATUS_STYLE[c.status]}`}
                >
                  {CLIENT_STATUS_LABELS[c.status]}
                </span>
              </li>
            ))}
          </ul>
          {ready && !hits.length ? (
            <p className="px-3 py-2 text-sm text-[#5b6b7a]">
              Nenhum cliente com «{term}».
            </p>
          ) : !ready ? (
            <p className="px-3 py-2 text-sm text-[#5b6b7a]">A procurar…</p>
          ) : null}
          <button
            type="button"
            onClick={() => go(allHref)}
            className="mt-1 w-full border-t border-[#ece9e2] px-3 pt-2.5 pb-1.5 text-left text-sm font-semibold text-[#083050] hover:underline"
          >
            Ver todos os resultados em Clientes ›
          </button>
        </div>
      ) : null}
    </div>
  );
}

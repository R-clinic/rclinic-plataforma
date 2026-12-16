"use client";

import { useId, useState } from "react";
import Link from "next/link";
import type { SettingsArea } from "@/lib/settings/sections";

/** Tirar acentos e maiúsculas para procurar ("faturacao" encontra "Faturação"). */
function plain(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Início das definições: lista compacta por assuntos, com pesquisa. */
export function SettingsIndex({ areas }: { areas: SettingsArea[] }) {
  const uid = useId();
  const [q, setQ] = useState("");
  const words = plain(q).split(/\s+/).filter(Boolean);
  const shown = areas
    .map((a) => ({
      ...a,
      items: a.items.filter((i) => {
        const text = plain(`${a.title} ${i.label} ${i.description}`);
        return words.every((w) => text.includes(w));
      }),
    }))
    .filter((a) => a.items.length);

  return (
    <div className="flex flex-col gap-5">
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="Procurar definição"
        placeholder="Procurar definição (ex.: férias, preços, lembretes)"
        className="h-11 w-full rounded-xl border-0 bg-[#f6f5f1] px-3 shadow-[inset_0_0_0_1px_#e6e2d9] outline-none focus:ring-4 focus:ring-[#083050]/20 sm:max-w-md"
      />
      {shown.length === 0 ? (
        <p className="text-sm text-[#5b6b7a]" role="status">
          Nenhuma definição com «{q}».
        </p>
      ) : null}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {shown.map((a, n) => {
          const id = `${uid}-${n}`;
          return (
            <section key={a.title} aria-labelledby={id}>
              <h2
                id={id}
                className="mb-2 px-1 text-xs font-semibold tracking-wide text-[#5b6b7a] uppercase"
              >
                {a.title}
              </h2>
              <ul className="shadow-card divide-y divide-[#ece9e2] overflow-hidden rounded-2xl bg-white">
                {a.items.map((i) => (
                  <li key={i.label}>
                    {i.href ? (
                      <Link
                        href={i.href}
                        className="flex items-center gap-3 px-4 py-3 hover:bg-[#f6f5f1]"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold text-[#083050]">
                            {i.label}
                          </span>
                          <span className="block text-sm text-[#5b6b7a]">
                            {i.description}
                          </span>
                        </span>
                        <span aria-hidden className="text-lg text-[#5b6b7a]">
                          ›
                        </span>
                      </Link>
                    ) : (
                      <div
                        aria-disabled="true"
                        className="flex items-center gap-3 bg-[#faf9f6] px-4 py-3"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2 font-semibold text-[#33475a]">
                            {i.label}
                            <span className="rounded bg-[#ece9e2] px-1.5 py-0.5 text-xs font-semibold text-[#33475a]">
                              {i.soon}
                            </span>
                          </span>
                          <span className="block text-sm text-[#5b6b7a]">
                            {i.description}
                          </span>
                        </span>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

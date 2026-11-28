"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { areaOf, SETTINGS_SECTIONS } from "@/lib/settings/sections";

/** Dentro de uma secção: voltar ao início das definições e abas da mesma área. */
export function SettingsNav({ permissions }: { permissions: string[] }) {
  const path = usePathname();
  const area = areaOf(path);
  if (!area) return null;
  const tabs = SETTINGS_SECTIONS.filter(
    (s) => s.area === area && permissions.includes(s.perm),
  );
  return (
    <nav aria-label="Definições" className="flex flex-col gap-3">
      <Link href="/definicoes" className="text-sm font-semibold underline">
        ← Todas as definições
      </Link>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted mr-1 text-sm">{area}:</span>
        {tabs.map((s) => {
          const on = path === s.href || path.startsWith(`${s.href}/`);
          return (
            <Link
              key={s.href}
              href={s.href}
              aria-current={on ? "page" : undefined}
              className={`flex h-10 items-center rounded-xl px-4 text-sm font-semibold ${
                on
                  ? "bg-[#083050] text-white"
                  : "border border-[#d5dbe2] bg-white text-[#33475a]"
              }`}
            >
              {s.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

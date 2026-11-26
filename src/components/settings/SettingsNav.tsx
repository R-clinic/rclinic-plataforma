"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SETTINGS_SECTIONS } from "@/lib/settings/sections";

export function SettingsNav({ permissions }: { permissions: string[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Definições" className="flex flex-wrap gap-2">
      {SETTINGS_SECTIONS.filter((s) => permissions.includes(s.perm)).map(
        (s) => {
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
        },
      )}
    </nav>
  );
}

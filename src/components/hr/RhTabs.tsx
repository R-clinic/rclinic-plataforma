"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/rh", label: "Ponto" },
  { href: "/rh/ausencias", label: "Férias e ausências" },
  { href: "/rh/resumo", label: "Resumo do mês" },
];

export function RhTabs() {
  const path = usePathname();
  return (
    <nav aria-label="RH" className="flex flex-wrap gap-2">
      {TABS.map((t) => {
        const on = path === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={on ? "page" : undefined}
            className={`flex h-10 items-center rounded-xl px-4 text-sm font-semibold ${on ? "bg-[#083050] text-white" : "border border-[#d5dbe2] bg-white text-[#33475a]"}`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}

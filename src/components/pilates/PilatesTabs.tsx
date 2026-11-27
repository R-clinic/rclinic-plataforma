"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  {
    href: "/aulas",
    label: "Aulas",
    perms: ["pilates.attendance", "pilates.manage"],
  },
  {
    href: "/aulas/turmas",
    label: "Turmas e lugares fixos",
    perms: ["pilates.manage"],
  },
  {
    href: "/aulas/mensalidades",
    label: "Mensalidades",
    perms: ["payments.manage"],
  },
  { href: "/aulas/acerto", label: "Acerto anual", perms: ["payments.manage"] },
];

export function PilatesTabs({ permissions }: { permissions: string[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Pilates" className="flex flex-wrap gap-2">
      {TABS.filter((t) => t.perms.some((p) => permissions.includes(p))).map(
        (t) => {
          const on =
            t.href === "/aulas"
              ? path === "/aulas" || path.startsWith("/aulas/aula")
              : path.startsWith(t.href);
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
        },
      )}
    </nav>
  );
}

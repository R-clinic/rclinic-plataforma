"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/agenda", label: "Agenda", perm: null },
  { href: "/clientes", label: "Clientes", perm: "clients.view" },
] as const;

/** Menu principal da área da equipa (só mostra o que a pessoa pode abrir). */
export function StaffNav({ permissions }: { permissions: string[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Principal" className="flex flex-1 flex-wrap gap-1">
      {LINKS.filter((l) => !l.perm || permissions.includes(l.perm)).map((l) => {
        const on = path === l.href || path.startsWith(`${l.href}/`);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={on ? "page" : undefined}
            className={`px-3 pt-5 pb-4 font-semibold ${
              on
                ? "text-brand border-accent border-b-[3px]"
                : "border-b-[3px] border-transparent text-[#4a5b6b] hover:text-[#083050]"
            }`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}

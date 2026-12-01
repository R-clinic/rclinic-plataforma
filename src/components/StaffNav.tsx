"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** perms: basta ter uma delas (vazio = toda a equipa). */
const LINKS: { href: string; label: string; perms: string[] }[] = [
  { href: "/agenda", label: "Agenda", perms: [] },
  { href: "/clientes", label: "Clientes", perms: ["clients.view"] },
  {
    href: "/aulas",
    label: "Pilates",
    perms: ["pilates.attendance", "pilates.manage", "payments.manage"],
  },
  { href: "/ponto", label: "Ponto", perms: [] },
  { href: "/rh", label: "RH", perms: ["hr.manage"] },
  {
    href: "/caixa",
    label: "Caixa",
    perms: ["payments.manage", "reports.billing"],
  },
  { href: "/relatorios", label: "Relatórios", perms: ["reports.view"] },
  {
    href: "/definicoes",
    label: "Definições",
    perms: ["staff.manage", "catalog.manage", "hr.manage", "site.manage"],
  },
];

/** Menu principal da área da equipa (só mostra o que a pessoa pode abrir). */
export function StaffNav({ permissions }: { permissions: string[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Principal" className="flex flex-1 flex-wrap gap-x-3">
      {LINKS.filter(
        (l) => !l.perms.length || l.perms.some((p) => permissions.includes(p)),
      ).map((l) => {
        const on = path === l.href || path.startsWith(`${l.href}/`);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={on ? "page" : undefined}
            className={`px-2 pt-5 pb-[18px] text-sm font-semibold tracking-[0.01em] ${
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
  );
}

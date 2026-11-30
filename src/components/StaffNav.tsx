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
    <nav aria-label="Principal" className="flex flex-1 flex-wrap gap-1">
      {LINKS.filter(
        (l) => !l.perms.length || l.perms.some((p) => permissions.includes(p)),
      ).map((l) => {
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

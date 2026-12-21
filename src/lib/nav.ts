/** Menu principal da área da equipa. perms: basta ter uma delas (vazio = toda a equipa). */
export const STAFF_LINKS: { href: string; label: string; perms: string[] }[] = [
  { href: "/hoje", label: "Hoje", perms: ["agenda.manage"] },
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
  {
    href: "/relatorios",
    label: "Relatórios",
    perms: ["reports.view", "finance.manage"],
  },
  {
    href: "/definicoes",
    label: "Definições",
    perms: ["staff.manage", "catalog.manage", "hr.manage", "site.manage"],
  },
];

/** Só o que a pessoa pode abrir. */
export function staffLinks(permissions: readonly string[]) {
  return STAFF_LINKS.filter(
    (l) => !l.perms.length || l.perms.some((p) => permissions.includes(p)),
  );
}

/** Página atual (também as de dentro: /clientes/… acende «Clientes»). */
export function isCurrent(path: string, href: string): boolean {
  return path === href || path.startsWith(`${href}/`);
}

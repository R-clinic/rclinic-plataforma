import Link from "next/link";

const TABS = [
  {
    id: "atividade",
    href: "/relatorios",
    label: "Atividade",
    perm: "reports.view",
  },
  {
    id: "ocupacao",
    href: "/relatorios/ocupacao",
    label: "Ocupação",
    perm: "reports.view",
  },
  {
    id: "financeiro",
    href: "/relatorios/financeiro",
    label: "Financeiro",
    perm: "finance.manage",
  },
  {
    id: "inquerito",
    href: "/relatorios/inquerito",
    label: "Inquérito",
    perm: "reports.view",
  },
  {
    id: "site",
    href: "/relatorios/site",
    label: "Site",
    perm: "reports.view",
  },
  {
    id: "margens",
    href: "/relatorios/margens",
    label: "Margens",
    perm: "finance.manage",
  },
  {
    id: "despesas",
    href: "/relatorios/despesas",
    label: "Despesas",
    perm: "finance.manage",
  },
] as const;

/** Separadores dos Relatórios (só os que a pessoa pode abrir). */
export function ReportsTabs({
  current,
  perms,
}: {
  current: (typeof TABS)[number]["id"];
  perms: Set<string>;
}) {
  const tabs = TABS.filter((t) => perms.has(t.perm));
  if (tabs.length < 2) return null;
  return (
    <nav
      aria-label="Relatórios"
      className="flex gap-6 overflow-x-auto border-b border-[#e6e2d9]"
    >
      {tabs.map((t) => (
        <Link
          key={t.id}
          href={t.href}
          aria-current={t.id === current ? "page" : undefined}
          className={`-mb-px shrink-0 border-b-2 py-2.5 font-semibold ${
            t.id === current
              ? "border-[#c89d56] text-[#083050]"
              : "border-transparent text-[#5b6b7a]"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

/** Secções das Definições e a permissão que cada uma pede. */
export const SETTINGS_SECTIONS = [
  { href: "/definicoes/equipa", label: "Equipa", perm: "staff.manage" },
  { href: "/definicoes/servicos", label: "Serviços", perm: "catalog.manage" },
  { href: "/definicoes/salas", label: "Salas", perm: "catalog.manage" },
  { href: "/definicoes/portal", label: "Portal", perm: "catalog.manage" },
  { href: "/definicoes/pilates", label: "Pilates", perm: "catalog.manage" },
  { href: "/definicoes/ponto", label: "Ponto e férias", perm: "hr.manage" },
  { href: "/definicoes/site", label: "Site", perm: "site.manage" },
  {
    href: "/definicoes/encerramentos",
    label: "Encerramentos",
    perm: "catalog.manage",
  },
] as const;

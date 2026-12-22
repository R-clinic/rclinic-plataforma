/**
 * Permissões agrupadas por área, com nomes simples para o ecrã da equipa.
 * Códigos que não estejam aqui aparecem em "Outras" com a descrição da BD.
 */
export const PERMISSION_GROUPS: {
  title: string;
  items: { code: string; label: string }[];
}[] = [
  {
    title: "Agenda",
    items: [
      { code: "agenda.view_own", label: "Ver a própria agenda" },
      { code: "agenda.view_all", label: "Ver a agenda de todos" },
      {
        code: "agenda.manage_own",
        label: "Marcar e alterar na própria agenda",
      },
      { code: "agenda.manage", label: "Marcar e alterar na agenda de todos" },
      {
        code: "agenda.outside_hours",
        label: "Marcar fora do horário (depois de confirmar)",
      },
    ],
  },
  {
    title: "Clientes",
    items: [
      { code: "clients.view", label: "Ver as fichas dos clientes" },
      { code: "clients.contacts", label: "Ver o telefone e o email" },
      { code: "clients.manage", label: "Criar e editar fichas" },
      { code: "clients.export", label: "Exportar a lista de clientes (Excel)" },
      { code: "clients.merge", label: "Juntar fichas repetidas" },
      { code: "clients.import", label: "Importar fichas do Zappy" },
      {
        code: "clinical.access",
        label: "Fichas clínicas dos utentes que acompanha",
      },
      {
        code: "clinical.documents",
        label:
          "Emitir declarações de inaptidão e pedidos de sessões da marcação",
      },
    ],
  },
  {
    title: "Pilates e pagamentos",
    items: [
      { code: "pilates.attendance", label: "Ver as aulas e marcar presenças" },
      {
        code: "pilates.manage",
        label: "Gerir turmas, lugares fixos, mensalidades e reposições",
      },
      { code: "payments.manage", label: "Registar e anular pagamentos" },
      {
        code: "billing.manage",
        label: "Faturação: ligação ao Moloni e definições",
      },
      { code: "stock.manage", label: "Produtos e stock" },
    ],
  },
  {
    title: "Definições",
    items: [
      {
        code: "catalog.manage",
        label: "Serviços, salas, encerramentos, portal e regras do Pilates",
      },
      { code: "site.manage", label: "Site da clínica" },
      { code: "staff.manage", label: "Equipa e permissões" },
    ],
  },
  {
    title: "Recursos humanos",
    items: [
      { code: "hr.manage", label: "Ponto, férias e ausências da equipa" },
      {
        code: "hr.sensitive",
        label: "Comprovativos de baixa (dados de saúde)",
      },
    ],
  },
  {
    title: "Relatórios e auditoria",
    items: [
      {
        code: "reports.view",
        label: "Relatórios da clínica (atividade e valores)",
      },
      { code: "reports.operational", label: "Relatórios de ocupação e faltas" },
      { code: "reports.billing", label: "Relatórios de faturação" },
      { code: "audit.view", label: "Registo de auditoria" },
      {
        code: "system.status",
        label: "«Pronto para arrancar?» e erros da plataforma",
      },
    ],
  },
];

/** Grupos com as permissões que existem na BD (as desconhecidas vão para "Outras"). */
export function groupPermissions(
  all: { code: string; description: string }[],
): { title: string; items: { code: string; label: string }[] }[] {
  const exists = new Set(all.map((p) => p.code));
  const known = new Set(
    PERMISSION_GROUPS.flatMap((g) => g.items.map((i) => i.code)),
  );
  const groups = PERMISSION_GROUPS.map((g) => ({
    title: g.title,
    items: g.items.filter((i) => exists.has(i.code)),
  })).filter((g) => g.items.length);
  const other = all
    .filter((p) => !known.has(p.code))
    .map((p) => ({ code: p.code, label: p.description }));
  if (other.length) groups.push({ title: "Outras", items: other });
  return groups;
}

/**
 * Exceções a gravar: só as permissões em que a escolha difere do nível de acesso.
 */
export function overridesFrom(
  wanted: Record<string, boolean>,
  rolePerms: string[],
): Record<string, boolean> {
  const role = new Set(rolePerms);
  return Object.fromEntries(
    Object.entries(wanted).filter(([code, on]) => on !== role.has(code)),
  );
}

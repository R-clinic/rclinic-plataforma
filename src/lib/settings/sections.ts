/**
 * Definições arrumadas por assuntos (lista compacta com pesquisa em /definicoes).
 * Cada entrada pede uma permissão; as que ainda não existem mostram a fase em
 * que chegam (`soon`) e não abrem.
 */
export type SettingsItem = {
  label: string;
  description: string;
  /** Página (sem página = ainda não existe). */
  href?: string;
  perm?: string;
  /** Ainda por fazer: em que fase chega. */
  soon?: string;
};

export type SettingsArea = { title: string; items: SettingsItem[] };

export const SETTINGS_AREAS: SettingsArea[] = [
  {
    title: "Agenda e equipa",
    items: [
      {
        label: "Equipa e acessos",
        description:
          "Colaboradores, níveis de acesso, horários, ausências, agenda própria.",
        href: "/definicoes/equipa",
        perm: "staff.manage",
      },
      {
        label: "Salas e gabinetes",
        description:
          "Gabinetes, ginásio e estúdio: lotação e atribuição automática.",
        href: "/definicoes/salas",
        perm: "catalog.manage",
      },
      {
        label: "Encerramentos",
        description: "Feriados e dias em que a clínica fecha.",
        href: "/definicoes/encerramentos",
        perm: "catalog.manage",
      },
      {
        label: "Lista de espera",
        description:
          "Prazos por urgência (muito urgente, urgente, normal, pouco urgente).",
        href: "/definicoes/lista-espera",
        perm: "catalog.manage",
      },
      {
        label: "Ponto e férias",
        description:
          "Como se pica o ponto (rede, localização) e regras de férias.",
        href: "/definicoes/ponto",
        perm: "hr.manage",
      },
    ],
  },
  {
    title: "Preços e faturação",
    items: [
      {
        label: "Serviços e especialidades",
        description: "Serviços, durações, preços, salas e especialidades.",
        href: "/definicoes/servicos",
        perm: "catalog.manage",
      },
      {
        label: "Packs",
        description: "Conjuntos de sessões (ex.: 10 sessões de fisioterapia).",
        href: "/definicoes/packs",
        perm: "catalog.manage",
      },
      {
        label: "Seguros e subsistemas",
        description:
          "Médis, Multicare, ADSE…: entidades para a ficha do cliente e o reembolso.",
        href: "/definicoes/seguros",
        perm: "catalog.manage",
      },
      {
        label: "Descontos",
        description:
          "Percentagem ou valor, com datas (promoção) e desconto habitual do cliente.",
        href: "/definicoes/descontos",
        perm: "catalog.manage",
      },
      {
        label: "Faturação (Moloni)",
        description:
          "Fatura-recibo automática no Moloni, série, formas de pagamento e isenção (Art. 9.º CIVA).",
        href: "/definicoes/faturacao",
        perm: "billing.manage",
      },
      {
        label: "Pagamentos online",
        description:
          "MB WAY e referência Multibanco, com um interruptor para cada opção.",
        href: "/definicoes/pagamentos-online",
        perm: "billing.manage",
      },
      {
        label: "Produtos e stock",
        description:
          "Artigos vendidos na receção (preço, IVA), entradas e acertos do stock.",
        href: "/definicoes/produtos",
        perm: "stock.manage",
      },
    ],
  },
  {
    title: "Pilates",
    items: [
      {
        label: "Preços do Pilates",
        description:
          "Mensalidades (1×, 2×, 3× por semana), aula avulsa, experimental e acerto anual.",
        href: "/definicoes/precos-pilates",
        perm: "catalog.manage",
      },
      {
        label: "Regras do Pilates",
        description:
          "Lotação, reposições, lista de espera e aula experimental.",
        href: "/definicoes/pilates",
        perm: "catalog.manage",
      },
    ],
  },
  {
    title: "Clientes online",
    items: [
      {
        label: "Portal do cliente",
        description:
          "Abrir o portal, antecedência para marcar e cancelar, serviços online.",
        href: "/definicoes/portal",
        perm: "catalog.manage",
      },
      {
        label: "Simulador da área de cliente",
        description: "Ver o portal como um cliente o vê, sem marcar a sério.",
        href: "/definicoes/simulador",
        perm: "catalog.manage",
      },
    ],
  },
  {
    title: "Ficha clínica",
    items: [
      {
        label: "Modelos da ficha clínica",
        description:
          "Perguntas da anamnese e da avaliação de cada especialidade.",
        href: "/definicoes/modelos-clinicos",
        perm: "catalog.manage",
      },
      {
        label: "Biblioteca de exercícios",
        description: "Exercícios para os planos que os utentes veem no portal.",
        href: "/definicoes/exercicios",
        perm: "catalog.manage",
      },
      {
        label: "Textos de consentimento",
        description:
          "Consentimento informado (assinado no tablet), com versão.",
        href: "/definicoes/consentimentos",
        perm: "catalog.manage",
      },
    ],
  },
  {
    title: "Mensagens e site",
    items: [
      {
        label: "Mensagens e lembretes",
        description:
          "Lembretes, avisos de marcação, notificações na app, vagas e registo de envios.",
        href: "/definicoes/mensagens",
        perm: "messages.manage",
      },
      {
        label: "Inquérito de satisfação",
        description:
          "Perguntas do inquérito enviado por email depois das consultas.",
        href: "/definicoes/inquerito",
        perm: "messages.manage",
      },
      {
        label: "Campanhas de mensagens",
        description:
          "Email e SMS de promoções e novidades, só para quem autorizou.",
        href: "/definicoes/campanhas",
        perm: "messages.manage",
      },
      {
        label: "Dados da clínica e site",
        description:
          "Contactos, morada, horário, dados legais e quem aparece na equipa do site.",
        href: "/definicoes/site",
        perm: "site.manage",
      },
      {
        label: "Promoções e novidades",
        description: "O que aparece em destaque no site, com datas.",
        href: "/definicoes/promocoes",
        perm: "site.manage",
      },
    ],
  },
  {
    title: "Dados",
    items: [
      {
        label: "Pronto para arrancar?",
        description:
          "O que falta para trocar o Zappy: contas, segurança, jurista, ensaios e erros da plataforma.",
        href: "/definicoes/arranque",
        perm: "system.status",
      },
      {
        label: "Importar do Zappy",
        description:
          "Lista de clientes exportada do Zappy (Excel ou CSV); marcações e fichas a seguir.",
        href: "/definicoes/importar",
        perm: "clients.import",
      },
      {
        label: "Registo de auditoria",
        description:
          "Quem abriu ou mudou fichas, marcações, pagamentos e definições, e quando.",
        href: "/definicoes/auditoria",
        perm: "audit.view",
      },
    ],
  },
];

/** As entradas com página, pela ordem do ecrã. */
export const SETTINGS_SECTIONS = SETTINGS_AREAS.flatMap((a) =>
  a.items
    .filter((i): i is SettingsItem & { href: string; perm: string } =>
      Boolean(i.href && i.perm),
    )
    .map((i) => ({
      href: i.href,
      label: i.label,
      perm: i.perm,
      area: a.title,
    })),
);

/** Permissões que abrem as definições. */
export const SETTINGS_PERMS = [
  ...new Set(SETTINGS_SECTIONS.map((s) => s.perm)),
];

/** Área da página atual (para mostrar só as abas dessa área). */
export function areaOf(path: string) {
  const hit = SETTINGS_SECTIONS.find(
    (s) => path === s.href || path.startsWith(`${s.href}/`),
  );
  return hit ? hit.area : null;
}

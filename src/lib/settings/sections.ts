/**
 * Definições organizadas por áreas (como a "Personalização à medida" do Zappy).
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
    title: "Clínica",
    items: [
      {
        label: "Dados da clínica e site",
        description:
          "Contactos, morada, horário, dados legais e quem aparece na equipa do site.",
        href: "/definicoes/site",
        perm: "site.manage",
      },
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
      {
        label: "Lista de espera",
        description:
          "Prazos por urgência (muito urgente, urgente, normal, pouco urgente).",
        href: "/definicoes/lista-espera",
        perm: "catalog.manage",
      },
      {
        label: "Encerramentos",
        description: "Feriados e dias em que a clínica fecha.",
        href: "/definicoes/encerramentos",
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
    title: "Preçário",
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
        label: "Pilates",
        description:
          "Mensalidades (1×, 2×, 3× por semana), aula avulsa, experimental e acerto anual.",
        href: "/definicoes/precos-pilates",
        perm: "catalog.manage",
      },
      {
        label: "Produtos",
        description: "Artigos vendidos na receção.",
        soon: "Depois da Moloni",
      },
      {
        label: "Importar dados",
        description: "Clientes, marcações e fichas vindos do Zappy.",
        soon: "Fase 7",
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
        label: "Regras do Pilates",
        description:
          "Lotação, reposições, lista de espera e aula experimental.",
        href: "/definicoes/pilates",
        perm: "catalog.manage",
      },
      {
        label: "Mensagens e lembretes",
        description:
          "Lembretes, avisos de marcação, notificações na app, vagas e registo de envios.",
        href: "/definicoes/mensagens",
        perm: "messages.manage",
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
    title: "Marketing e fidelização",
    items: [
      {
        label: "Promoções e novidades",
        description: "O que aparece em destaque no site, com datas.",
        href: "/definicoes/promocoes",
        perm: "site.manage",
      },
      {
        label: "Descontos",
        description:
          "Percentagem ou valor, com datas (promoção) e desconto habitual do cliente.",
        href: "/definicoes/descontos",
        perm: "catalog.manage",
      },
      {
        label: "Campanhas de mensagens",
        description:
          "Email e SMS de promoções e novidades, só para quem autorizou.",
        href: "/definicoes/campanhas",
        perm: "messages.manage",
      },
    ],
  },
  {
    title: "Faturação",
    items: [
      {
        label: "Moloni e isenção de IVA",
        description:
          "Fatura-recibo automática no Moloni, série, formas de pagamento e isenção (Art. 9.º CIVA).",
        href: "/definicoes/faturacao",
        perm: "billing.manage",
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

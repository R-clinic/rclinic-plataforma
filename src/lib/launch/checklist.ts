/**
 * «Pronto para arrancar?»: o que falta para trocar o Zappy pela plataforma.
 * Parte verifica-se sozinha (chaves na Vercel e definições na base de dados), o resto
 * marca-se à mão. Só sim/não e números: nada de chaves nem de dados de clientes.
 */

export type EnvFlags = {
  email: boolean;
  sms: boolean;
  push: boolean;
  moloni: boolean;
  payments: boolean;
  oauth: boolean;
  secretKey: boolean;
  /** Endereço público é o da clínica (https://agenda.rclinicvagos.pt). */
  domain: boolean;
};

export type LaunchStatus = {
  require_mfa: boolean;
  portal_open: boolean;
  moloni_enabled: boolean;
  moloni_setup: boolean;
  online_payments_on: boolean;
  reminders_on: boolean;
  site_missing: string[];
  cron_jobs: string[];
  cron_urls: number;
  admins_with_account: number;
  staff_with_account: number;
  staff_active: number;
  clients: number;
  clients_imported: number;
  errors_open: number;
};

export type ManualTask = {
  done: boolean;
  note: string | null;
  at: string | null;
};

export type CheckState = "ok" | "todo" | "test" | "info";

export type CheckItem = {
  key: string;
  label: string;
  /** O que está a acontecer agora, numa frase. */
  detail: string;
  state: CheckState;
  /** Marca-se à mão (botão «Feito»). */
  manual?: boolean;
  /** Não impede o arranque (fica de fora da contagem). */
  optional?: boolean;
  href?: string;
  /** Guia em docs/ (nome do ficheiro). */
  guide?: string;
};

export type CheckSection = { title: string; items: CheckItem[] };

/** Tarefas automáticas que têm de existir (pg_cron). */
export const REQUIRED_CRON_JOBS = [
  "faturas",
  "feriados",
  "mensagens",
  "pedidos-contacto",
  "pilates-manutencao",
  "reservas-por-pagar",
];

const SITE_FIELDS: Record<string, string> = {
  company_name: "nome da empresa",
  nif: "NIF",
  ers_number: "n.º da ERS",
  address: "morada",
  phone: "telefone",
  email: "email",
};

type ManualDef = Omit<CheckItem, "state" | "detail" | "manual"> & {
  /** Frase enquanto não está feito. */
  todo: string;
};

/** Passos marcados à mão, por secção (as chaves ficam na tabela `launch_tasks`). */
export const MANUAL_TASKS: Record<string, ManualDef[]> = {
  accounts: [
    {
      key: "supabase_pro",
      label: "Base de dados no plano Pro",
      todo: "No plano gratuito não há cópias de segurança diárias. Passar antes do 1.º dado real.",
      guide: "GUIA-CONTAS.md",
    },
    {
      key: "vercel_pro",
      label: "Vercel no plano Pro",
      todo: "O plano gratuito não é para uso comercial.",
      guide: "GUIA-CONTAS.md",
    },
    {
      key: "smtp_brevo",
      label: "Emails da Brevo ligados ao Supabase (SMTP)",
      todo: "Sem isto os clientes não recebem o código para entrar.",
      guide: "GUIA-EMAIL-E-GOOGLE.md",
    },
    {
      key: "email_templates",
      label: "Modelos de email em português no Supabase",
      todo: "Copiar os modelos para Authentication → Email Templates.",
      guide: "GUIA-EMAIL-E-GOOGLE.md",
    },
    {
      key: "leaked_passwords",
      label: "Proteção contra palavras-passe divulgadas",
      todo: "Ligar no Supabase (Auth), só existe no plano Pro.",
    },
    {
      key: "dpas",
      label: "Acordos de proteção de dados aceites",
      todo: "Supabase, Vercel, Brevo, Moloni e Google: aceitar o DPA em cada painel.",
    },
    {
      key: "workspace",
      label: "Emails da equipa (Google Workspace)",
      todo: "Caixas @rclinicvagos.pt para a equipa.",
      guide: "GUIA-EMAIL-EQUIPA.md",
      optional: true,
    },
  ],
  security: [
    {
      key: "backup_restore",
      label: "Ensaio: recuperar uma cópia de segurança",
      todo: "Só se confia numa cópia depois de a recuperar uma vez.",
    },
  ],
  legal: [
    {
      key: "legal_mfa",
      label: "Jurista: 2.º fator para a ficha clínica (dúvida 18)",
      todo: "Por perguntar. Até lá, ligar o 2.º fator antes de dados clínicos reais.",
    },
    {
      key: "legal_retention",
      label: "Jurista: quanto tempo se guardam as fichas (dúvida 5)",
      todo: "Por perguntar.",
    },
    {
      key: "legal_aipd",
      label: "Jurista: avaliação de impacto e encarregado de dados (dúvida 4)",
      todo: "Por perguntar. Há um rascunho em docs/AIPD.md.",
    },
    {
      key: "legal_site",
      label: "Jurista: o que o site tem de mostrar (dúvidas 24–25)",
      todo: "Livro de Reclamações, ERS, política de privacidade.",
    },
    {
      key: "accountant_vendus",
      label: "Contabilista: faturas antigas do Zappy/Vendus (dúvida 19)",
      todo: "Como se guardam as faturas e o SAF-T depois da mudança.",
    },
  ],
  trial: [
    {
      key: "trial_agenda",
      label: "Experimentar a agenda e a Caixa numa manhã",
      todo: "Com dados fictícios, como num dia normal.",
    },
    {
      key: "trial_pilates",
      label: "Experimentar o Pilates",
      todo: "Turmas, lugares fixos, mensalidades.",
    },
    {
      key: "trial_hr",
      label: "Experimentar o ponto e as férias",
      todo: "Picar o ponto no aparelho da clínica.",
    },
    {
      key: "trial_portal",
      label: "Experimentar a área de cliente no telemóvel",
      todo: "Entrar com o código, marcar e desmarcar.",
    },
    {
      key: "zappy_headers",
      label: "Zappy: títulos das colunas das marcações, packs e fichas",
      todo: "Só a 1.ª linha de cada ficheiro, sem dados de clientes.",
    },
  ],
};

function manual(def: ManualDef, tasks: Record<string, ManualTask>): CheckItem {
  const t = tasks[def.key];
  const { todo, ...rest } = def;
  return {
    ...rest,
    manual: true,
    state: t?.done ? "ok" : "todo",
    detail: t?.done ? (t.note ?? "Feito.") : todo,
  };
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function buildChecklist(
  env: EnvFlags,
  db: LaunchStatus,
  tasks: Record<string, ManualTask>,
): CheckSection[] {
  const m = (section: string) =>
    MANUAL_TASKS[section].map((d) => manual(d, tasks));
  const missingCron = REQUIRED_CRON_JOBS.filter(
    (j) => !db.cron_jobs.includes(j),
  );
  const siteMissing = db.site_missing
    .map((f) => SITE_FIELDS[f] ?? f)
    .join(", ");

  const connections: CheckItem[] = [
    {
      key: "email",
      label: "Envio de emails (Brevo)",
      state: env.email ? "ok" : "test",
      detail: env.email
        ? "Ligado: lembretes, avisos e faturas saem por email."
        : "Em modo de teste: nenhum email sai. Faltam as chaves da Brevo na Vercel.",
      guide: "GUIA-EMAIL-E-GOOGLE.md",
    },
    {
      key: "sms",
      label: "Envio de SMS",
      state: env.sms ? "ok" : "test",
      detail: env.sms
        ? "Ligado."
        : "Em modo de teste: falta escolher o fornecedor de SMS.",
    },
    {
      key: "push",
      label: "Notificações na app",
      state: env.push ? "ok" : "test",
      detail: env.push
        ? "Ligadas."
        : "Em modo de teste: faltam as chaves VAPID na Vercel.",
      optional: true,
    },
    {
      key: "moloni",
      label: "Faturação no Moloni",
      state:
        env.moloni && db.moloni_enabled && db.moloni_setup
          ? "ok"
          : env.moloni
            ? "todo"
            : "test",
      detail: !env.moloni
        ? "Em modo de teste: falta criar a conta e pôr as chaves na Vercel."
        : !db.moloni_enabled || !db.moloni_setup
          ? "As chaves estão lá. Falta escolher a empresa e a série e ligar."
          : "Ligado: as faturas-recibo saem a sério.",
      href: "/definicoes/faturacao",
    },
    {
      key: "payments",
      label: "Pagamentos online (MB WAY e Multibanco)",
      state: env.payments ? "ok" : "test",
      detail: env.payments
        ? "Empresa ligada."
        : "Em modo de teste: falta escolher a empresa (ifthenpay, Eupago ou easypay).",
      href: "/definicoes/pagamentos-online",
      optional: true,
    },
    {
      key: "oauth",
      label: "Entrar com Google na área de cliente",
      state: env.oauth ? "ok" : "info",
      detail: env.oauth ? "Ligado." : "Desligado (opcional).",
      optional: true,
      guide: "GUIA-EMAIL-E-GOOGLE.md",
    },
    {
      key: "domain",
      label: "Endereço agenda.rclinicvagos.pt",
      state: env.domain ? "ok" : "todo",
      detail: env.domain
        ? "A plataforma usa o endereço da clínica."
        : "A plataforma ainda não usa o endereço da clínica (variável NEXT_PUBLIC_SITE_URL).",
    },
    {
      key: "cron",
      label: "Tarefas automáticas",
      state:
        env.secretKey && missingCron.length === 0 && db.cron_urls >= 2
          ? "ok"
          : "todo",
      detail: !env.secretKey
        ? "Falta a chave secreta do Supabase na Vercel."
        : missingCron.length
          ? `Faltam: ${missingCron.join(", ")}.`
          : db.cron_urls < 2
            ? "Falta o endereço das mensagens ou das faturas na base de dados."
            : "Lembretes, faturas, Pilates, feriados e reservas correm sozinhos.",
    },
    ...m("accounts"),
  ];

  const security: CheckItem[] = [
    {
      key: "mfa",
      label: "2.º fator na entrada da equipa",
      state: db.require_mfa ? "ok" : "todo",
      detail: db.require_mfa
        ? "Ligado: a equipa entra com o código da app de autenticação."
        : "Desligado. Tem de estar ligado antes de dados clínicos reais.",
    },
    {
      key: "admins",
      label: "Dois administradores com conta",
      state: db.admins_with_account >= 2 ? "ok" : "todo",
      detail:
        db.admins_with_account >= 2
          ? `${db.admins_with_account} administradores.`
          : "Só há um: se perder o acesso, ninguém consegue entrar como administrador.",
      href: "/definicoes/equipa",
      optional: true,
    },
    {
      key: "errors",
      label: "Erros da plataforma",
      state: db.errors_open === 0 ? "ok" : "todo",
      detail:
        db.errors_open === 0
          ? "Nenhum erro por ver nos últimos 14 dias."
          : `${plural(db.errors_open, "erro por ver", "erros por ver")} nos últimos 14 dias (lista em baixo).`,
      href: "#erros",
    },
    ...m("security"),
  ];

  const clinic: CheckItem[] = [
    {
      key: "site",
      label: "Dados da clínica (site, faturas, declarações)",
      state: db.site_missing.length === 0 ? "ok" : "todo",
      detail:
        db.site_missing.length === 0
          ? "Preenchidos."
          : `Falta: ${siteMissing}.`,
      href: "/definicoes/site",
    },
    {
      key: "staff",
      label: "Equipa com conta",
      state:
        db.staff_active > 0 && db.staff_with_account >= db.staff_active
          ? "ok"
          : "todo",
      detail: `${db.staff_with_account} de ${plural(db.staff_active, "colaborador ativo", "colaboradores ativos")} já ${db.staff_with_account === 1 ? "entrou" : "entraram"}.`,
      href: "/definicoes/equipa",
    },
    {
      key: "clients",
      label: "Clientes do Zappy",
      state: db.clients_imported > 0 ? "ok" : "todo",
      detail:
        db.clients_imported > 0
          ? `${plural(db.clients_imported, "ficha importada", "fichas importadas")}.`
          : "Ainda não se importou a lista (só em produção, com dados reais).",
      href: "/definicoes/importar",
    },
    {
      key: "reminders",
      label: "Lembretes da véspera",
      state: db.reminders_on ? "ok" : "todo",
      detail: db.reminders_on ? "Ligados." : "Desligados.",
      href: "/definicoes/mensagens",
    },
    {
      key: "portal",
      label: "Área de cliente aberta",
      state: db.portal_open ? "ok" : "info",
      detail: db.portal_open
        ? "Aberta: os clientes marcam online."
        : "Fechada. Abre-se no dia do arranque.",
      href: "/definicoes/portal",
      optional: true,
    },
  ];

  return [
    { title: "Contas e ligações", items: connections },
    { title: "Segurança", items: security },
    { title: "Clínica", items: clinic },
    { title: "Jurista e contabilista", items: m("legal") },
    { title: "Experimentar antes de arrancar", items: m("trial") },
  ];
}

/** Quantos dos passos obrigatórios estão prontos. */
export function progress(sections: CheckSection[]): {
  done: number;
  total: number;
} {
  const required = sections.flatMap((s) => s.items).filter((i) => !i.optional);
  return {
    done: required.filter((i) => i.state === "ok").length,
    total: required.length,
  };
}

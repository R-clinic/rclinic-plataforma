import type { Database } from "@/lib/supabase/database.types";
import { formatEuros } from "@/lib/money";
import { addDays, dateKeyOf, formatMonth, formatTime } from "@/lib/time/lisbon";
import { displayPhone, escapeHtml, toSmsText } from "./text";

export type MessageKind = Database["public"]["Enums"]["message_kind"];
export type MessageChannel = Database["public"]["Enums"]["message_channel"];

/** Datas guardadas com os avisos de marcação e as notificações da equipa (nunca dados de saúde). */
export type NoticeDetails = {
  times: string[];
  count: number;
  old: string | null;
  pending: boolean;
  /** Só nas notificações da equipa. `declined` = desmarcou no link do lembrete. */
  what?: "created" | "changed" | "cancelled" | "declined";
};

/** Lê os detalhes vindos da BD com cuidado (jsonb). */
export function parseDetails(v: unknown): NoticeDetails | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const times = Array.isArray(o.times)
    ? o.times.filter((t): t is string => typeof t === "string")
    : [];
  if (!times.length) return null;
  const what =
    o.what === "created" ||
    o.what === "changed" ||
    o.what === "cancelled" ||
    o.what === "declined"
      ? o.what
      : undefined;
  return {
    times,
    count: typeof o.count === "number" ? o.count : times.length,
    old: typeof o.old === "string" ? o.old : null,
    pending: o.pending === true,
    what,
  };
}

/** Aviso da mensalidade por pagar: meses em dívida ('AAAA-MM-01'), total e se se paga online. */
export type OverdueDetails = {
  months: string[];
  cents: number;
  online: boolean;
};

const MONTH_KEY = /^\d{4}-\d{2}-01$/;

/** Lê os detalhes do aviso da mensalidade (jsonb da BD). */
export function parseOverdueDetails(v: unknown): OverdueDetails | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const months = Array.isArray(o.months)
    ? o.months.filter(
        (m): m is string => typeof m === "string" && MONTH_KEY.test(m),
      )
    : [];
  const cents = typeof o.cents === "number" ? Math.round(o.cents) : 0;
  if (!months.length || cents <= 0) return null;
  return { months, cents, online: o.online === true };
}

/** "dezembro de 2026" · "novembro e dezembro de 2026" · "outubro, novembro e dezembro de 2026" */
export function overdueMonthsText(months: string[]): string {
  const sorted = [...months].sort();
  const sameYear = sorted.every((m) => m.slice(0, 4) === sorted[0].slice(0, 4));
  const names = sorted.map((m) =>
    sameYear ? formatMonth(m).replace(/ de \d{4}$/, "") : formatMonth(m),
  );
  const list =
    names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}`;
  return sameYear ? `${list} de ${sorted[0].slice(0, 4)}` : list;
}

/** Dados da clínica usados nas mensagens (vêm de Definições → Site e Portal). */
export type ClinicInfo = {
  phone: string | null;
  address: string | null;
  portalOpen: boolean;
  /** Endereço da plataforma, ex.: https://agenda.rclinicvagos.pt */
  appUrl: string;
};

export type MessageInput = {
  kind: MessageKind;
  channel: MessageChannel;
  firstName: string | null;
  startsAt: string | null;
  offerExpiresAt: string | null;
  now: Date;
  details?: NoticeDetails | null;
  /** Campanhas: texto escrito na Definições → Campanhas e link "deixar de receber". */
  campaign?: { subject: string | null; body: string } | null;
  unsubUrl?: string | null;
  /** Lembretes de consulta: link «Confirmar ou desmarcar» (/r/<código>). */
  replyUrl?: string | null;
  /** Inquérito de satisfação: link /inquerito/<código>. */
  surveyUrl?: string | null;
  /** Aviso da mensalidade por pagar. */
  overdue?: OverdueDetails | null;
};

export type Rendered = {
  subject: string | null;
  text: string;
  html: string | null;
};

const WEEKDAY = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"];
const WEEKDAY_LONG = [
  "domingo",
  "segunda-feira",
  "terça-feira",
  "quarta-feira",
  "quinta-feira",
  "sexta-feira",
  "sábado",
];

function dayParts(iso: string, now: Date) {
  const d = new Date(iso);
  const key = dateKeyOf(d);
  const today = dateKeyOf(now);
  const [y, m, day] = key.split("-").map(Number);
  const wd = new Date(Date.UTC(y, m - 1, day)).getUTCDay();
  const ddmm = `${String(day).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
  return {
    time: formatTime(d),
    isToday: key === today,
    isTomorrow: key === addDays(today, 1),
    short: `${WEEKDAY[wd]} ${ddmm}`,
    long: `${WEEKDAY_LONG[wd]}, ${ddmm}`,
  };
}

function host(appUrl: string) {
  return appUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

/** Nome curto para o SMS (cabe sempre nos 160 caracteres). */
function smsName(n: string | null) {
  const s = toSmsText(n ?? "").split(" ")[0] ?? "";
  return s.length > 15 ? s.slice(0, 15) : s;
}

/**
 * SMS: sem acentos, até 160 caracteres, **sem dados de saúde** (nem serviço,
 * nem especialidade, nem profissional). Só dia, hora e como avisar a clínica.
 */
export function renderSms(input: MessageInput, clinic: ClinicInfo): string {
  const phone = displayPhone(clinic.phone);
  const name = smsName(input.firstName);
  const hello = name ? `Ola ${name}, ` : "";
  if (input.kind === "campaign" && input.campaign) {
    return campaignSmsText(
      input.campaign.body,
      input.firstName,
      input.unsubUrl ?? null,
    );
  }
  let body: string;
  if (input.kind === "test") {
    body =
      "Rclinic: mensagem de teste. Se a recebeu, o envio de SMS esta a funcionar.";
  } else if (input.kind === "waitlist_offer" && input.startsAt) {
    const d = dayParts(input.startsAt, input.now);
    const until = input.offerExpiresAt
      ? ` ate as ${formatTime(new Date(input.offerExpiresAt))}`
      : "";
    const how = clinic.portalOpen
      ? ` em ${host(clinic.appUrl)}/cliente/pilates`
      : phone
        ? ` pelo ${phone}`
        : "";
    body = `Rclinic: ${hello}abriu uma vaga na aula de ${d.isToday ? "hoje" : d.short} as ${d.time}. Confirme${until}${how}.`;
  } else if (input.startsAt) {
    const d = dayParts(input.startsAt, input.now);
    const what =
      input.kind === "class_reminder" ? "a sua aula" : "a sua consulta";
    const when = d.isTomorrow ? `amanha (${d.short})` : d.short;
    const tail = input.replyUrl
      ? ` Confirme ou desmarque: ${host(input.replyUrl)}`
      : phone
        ? ` Se nao puder vir, avise-nos: ${phone}`
        : clinic.portalOpen
          ? ` Para desmarcar: ${host(clinic.appUrl)}/cliente`
          : "";
    body = `Rclinic: ${hello}lembramos ${what} ${when} as ${d.time}.${tail}`;
  } else {
    body = "Rclinic: mensagem da clinica.";
  }
  let text = toSmsText(body);
  // Por segurança: se passar de 160, tira a saudação.
  if (text.length > 160 && hello) text = toSmsText(body.replace(hello, ""));
  return text.length > 160 ? text.slice(0, 160) : text;
}

/** No máximo 3 SMS por mensagem de campanha (cada parte custa como um SMS). */
export const CAMPAIGN_SMS_MAX = 459;

/** Troca {nome} pelo primeiro nome (ou nada) e arruma espaços à volta. */
export function fillName(text: string, firstName: string | null): string {
  return text
    .replace(/\{nome\}/gi, (firstName ?? "").trim())
    .replace(/[ \t]+([,.!?;:])/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/** SMS de campanha: sem acentos, com o link "Sair" no fim (obrigatório). */
export function campaignSmsText(
  body: string,
  firstName: string | null,
  unsubUrl: string | null,
): string {
  const tail = unsubUrl ? ` Sair: ${host(unsubUrl)}` : "";
  const text = toSmsText(`${fillName(body, smsName(firstName))}${tail}`);
  if (text.length <= CAMPAIGN_SMS_MAX) return text;
  // Demasiado comprido: corta o texto, nunca o link de saída.
  const room = CAMPAIGN_SMS_MAX - toSmsText(tail).length - 1;
  return toSmsText(
    `${toSmsText(fillName(body, null)).slice(0, room).trim()}${tail}`,
  );
}

type Day = ReturnType<typeof dayParts>;
const noticeWhen = (d: Day) =>
  d.isToday ? `hoje (${d.long})` : d.isTomorrow ? `amanhã (${d.long})` : d.long;
const shortDay = (d: Day) =>
  d.isToday ? "hoje" : d.isTomorrow ? "amanhã" : d.short.replace("sab", "sáb");

/** Título, assunto e linhas dos avisos de marcação (email e notificação). */
function noticeParts(kind: MessageKind, det: NoticeDetails, now: Date) {
  const days = det.times.map((t) => dayParts(t, now));
  const first = days[0];
  const more = det.count > 1;
  const extra = det.count > days.length ? det.count - days.length : 0;
  const list = days.map((d) => `${d.long}, às ${d.time}`);
  if (extra) list.push(`e mais ${extra}`);
  if (kind === "booking_cancelled") {
    return {
      title: more ? "Marcações canceladas" : "Marcação cancelada",
      subject: more
        ? `Marcações canceladas (${det.count})`
        : `Marcação cancelada: ${shortDay(first)} às ${first.time}`,
      push: more
        ? `Foram canceladas ${det.count} marcações.`
        : `A sua marcação de ${shortDay(first)} às ${first.time} foi cancelada.`,
      lines: more
        ? ["Foram canceladas as suas marcações:", ...list.map((l) => `• ${l}`)]
        : [
            `A sua marcação de ${noticeWhen(first)}, às ${first.time}, foi cancelada.`,
          ],
    };
  }
  if (kind === "booking_changed") {
    const old = det.old ? dayParts(det.old, now) : null;
    return {
      title: "Marcação alterada",
      subject: `Marcação alterada: ${shortDay(first)} às ${first.time}`,
      push: `A sua marcação passou para ${shortDay(first)} às ${first.time}.`,
      lines: [
        old
          ? `A sua marcação de ${old.long}, às ${old.time}, passou para ${noticeWhen(first)}, às ${first.time}.`
          : `A sua marcação passou para ${noticeWhen(first)}, às ${first.time}.`,
      ],
    };
  }
  if (det.pending) {
    return {
      title: "Pedido de marcação recebido",
      subject: `Pedido de marcação: ${shortDay(first)} às ${first.time}`,
      push: `Recebemos o seu pedido para ${shortDay(first)} às ${first.time}. Vamos confirmar.`,
      lines: [
        `Recebemos o seu pedido de marcação para ${noticeWhen(first)}, às ${first.time}.`,
        "A receção vai confirmar e enviamos-lhe outro aviso.",
      ],
    };
  }
  return {
    title: more ? "Marcações confirmadas" : "Marcação confirmada",
    subject: more
      ? `Marcações confirmadas (${det.count})`
      : `Marcação confirmada: ${shortDay(first)} às ${first.time}`,
    push: more
      ? `Ficaram marcadas ${det.count} sessões, a primeira ${shortDay(first)} às ${first.time}.`
      : `A sua marcação ficou para ${shortDay(first)} às ${first.time}.`,
    lines: more
      ? ["Ficaram marcadas as suas sessões:", ...list.map((l) => `• ${l}`)]
      : [`A sua marcação ficou para ${noticeWhen(first)}, às ${first.time}.`],
  };
}

function wrapHtml(title: string, paragraphs: string[], footer: string) {
  const ps = paragraphs
    .map(
      (p) =>
        `<p style="margin:0 0 14px;font-size:16px;line-height:1.5;color:#0b1f33">${p}</p>`,
    )
    .join("");
  return `<!doctype html><html lang="pt-PT"><body style="margin:0;background:#f4f3ef;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f3ef;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:18px;padding:28px">
<tr><td style="border-top:3px solid #c89d56;padding-top:18px">
<p style="margin:0 0 6px;font-size:13px;font-weight:700;letter-spacing:.08em;color:#083050">RCLINIC</p>
<h1 style="margin:0 0 16px;font-size:22px;color:#083050">${title}</h1>
${ps}
<p style="margin:22px 0 0;font-size:13px;line-height:1.5;color:#5b6b7a">${footer}</p>
</td></tr></table></td></tr></table></body></html>`;
}

/** Email: com acentos e um pouco mais de detalhe; também sem dados de saúde. */
export function renderEmail(input: MessageInput, clinic: ClinicInfo): Rendered {
  const phone = displayPhone(clinic.phone);
  const name = (input.firstName ?? "").trim();
  const hello = name ? `Olá ${name},` : "Olá,";
  const portal = clinic.portalOpen
    ? `${clinic.appUrl.replace(/\/$/, "")}/cliente`
    : null;
  const contact = [
    phone ? `telefone ${phone}` : null,
    portal ? `área de cliente (${portal})` : null,
  ]
    .filter(Boolean)
    .join(" ou ");
  const where = clinic.address ? `Morada: ${clinic.address}.` : null;
  const footer =
    "Recebe este email porque tem uma marcação na Rclinic. Para deixar de receber lembretes, " +
    (portal ? "mude as preferências na área de cliente ou " : "") +
    "avise-nos na receção.";

  if (input.kind === "test") {
    const text =
      "Mensagem de teste da Rclinic. Se a recebeu, o envio de emails está a funcionar.";
    return {
      subject: "Rclinic — mensagem de teste",
      text,
      html: wrapHtml(
        "Mensagem de teste",
        [escapeHtml(text)],
        "Enviada a partir de Definições → Mensagens.",
      ),
    };
  }
  if (input.kind === "campaign" && input.campaign) {
    const subject = fillName(input.campaign.subject ?? "Rclinic", name || null);
    const paras = fillName(input.campaign.body, name || null)
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean);
    const unsub = input.unsubUrl ?? null;
    const legal =
      "Recebe este email porque autorizou receber novidades da Rclinic.";
    return {
      subject,
      text:
        paras.join("\n\n") +
        `\n\n${legal}${unsub ? ` Para deixar de receber: ${unsub}` : ""}`,
      html: wrapHtml(
        escapeHtml(subject),
        paras.map((p) => escapeHtml(p).replace(/\n/g, "<br>")),
        escapeHtml(legal) +
          (unsub
            ? ` <a href="${escapeHtml(unsub)}" style="color:#083050">Deixar de receber</a>.`
            : ""),
      ),
    };
  }
  if (input.kind === "survey" && input.surveyUrl) {
    // Inquérito: não diz qual foi a consulta (nada de serviço nem profissional).
    const url = input.surveyUrl;
    const unsub = input.unsubUrl ?? null;
    const lines = [
      hello,
      "Obrigado por ter escolhido a Rclinic. Queremos saber como correu: são poucas perguntas e demora cerca de um minuto.",
    ];
    const legal =
      "Recebe este email porque autorizou receber inquéritos de satisfação da Rclinic.";
    return {
      subject: "Como correu na Rclinic?",
      text:
        [...lines, `Responder: ${url}`].join("\n\n") +
        `\n\n${legal}${unsub ? ` Para deixar de receber: ${unsub}` : ""}`,
      html: wrapHtml(
        "Como correu?",
        [
          ...lines.map(escapeHtml),
          `<a href="${escapeHtml(url)}" style="display:inline-block;background:#083050;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:12px">Responder</a>`,
        ],
        escapeHtml(legal) +
          (unsub
            ? ` <a href="${escapeHtml(unsub)}" style="color:#083050">Deixar de receber</a>.`
            : ""),
      ),
    };
  }
  if (input.kind === "pilates_overdue" && input.overdue) {
    // Mensalidade por pagar: só o mês e o valor. Nunca «Pilates», serviço, profissional nem
    // nada de saúde (as mensagens podem ser lidas por outras pessoas).
    const o = input.overdue;
    const pay = o.online && portal ? `${portal}/pagamentos` : null;
    const many = o.months.length > 1;
    const lines = [
      hello,
      many
        ? `As mensalidades de ${overdueMonthsText(o.months)} ainda não estão pagas (total ${formatEuros(o.cents)}).`
        : `A mensalidade de ${overdueMonthsText(o.months)} ainda não está paga (${formatEuros(o.cents)}).`,
      pay
        ? "Pode pagar online por MB WAY ou referência Multibanco, ou na receção."
        : "Pode pagar na receção, na próxima vez que vier.",
      "Se já pagou, não precisa de fazer nada: obrigado e desculpe o incómodo.",
      ...(phone ? [`Alguma dúvida? Ligue-nos para o ${phone}.`] : []),
    ];
    const legal =
      "Recebe este email porque tem uma mensalidade na Rclinic. Para deixar de receber avisos, " +
      (portal ? "mude as preferências na área de cliente ou " : "") +
      "avise-nos na receção.";
    return {
      subject: "Rclinic — mensalidade por pagar",
      text:
        [...lines, ...(pay ? [`Pagar: ${pay}`] : [])].join("\n\n") +
        `\n\n${legal}`,
      html: wrapHtml(
        "Mensalidade por pagar",
        [
          ...lines.map(escapeHtml),
          ...(pay
            ? [
                `<a href="${escapeHtml(pay)}" style="display:inline-block;background:#083050;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:12px">Pagar agora</a>`,
              ]
            : []),
        ],
        escapeHtml(legal),
      ),
    };
  }
  if (input.kind === "winback") {
    // Convite para voltar: só factos (a clínica está disponível e como marcar). Nada de serviço,
    // profissional, estado de saúde, promessas de resultados nem preços (dúvidas 24 e 30).
    const unsub = input.unsubUrl ?? null;
    const book = portal ? `${portal}/marcar` : null;
    const lines = [
      hello,
      "Há algum tempo que não nos visita. Se precisar de nós, estamos cá para o(a) receber.",
      book
        ? phone
          ? `Pode marcar online ou pelo telefone ${phone}.`
          : "Pode marcar online."
        : phone
          ? `Para marcar, ligue-nos para o ${phone}.`
          : "Para marcar, fale connosco na receção.",
      ...(where ? [where] : []),
    ];
    const legal =
      "Recebe este email porque autorizou receber novidades da Rclinic por email.";
    return {
      subject: "Há algum tempo que não nos vemos",
      text:
        [...lines, ...(book ? [`Marcar: ${book}`] : [])].join("\n\n") +
        `\n\n${legal}${unsub ? ` Para deixar de receber: ${unsub}` : ""}`,
      html: wrapHtml(
        "Há algum tempo que não nos vemos",
        [
          ...lines.map(escapeHtml),
          ...(book
            ? [
                `<a href="${escapeHtml(book)}" style="display:inline-block;background:#083050;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:12px">Marcar</a>`,
              ]
            : []),
        ],
        escapeHtml(legal) +
          (unsub
            ? ` <a href="${escapeHtml(unsub)}" style="color:#083050">Deixar de receber</a>.`
            : ""),
      ),
    };
  }
  if (
    (input.kind === "booking_created" ||
      input.kind === "booking_changed" ||
      input.kind === "booking_cancelled") &&
    input.details
  ) {
    const n = noticeParts(input.kind, input.details, input.now);
    const tail =
      input.kind === "booking_cancelled"
        ? contact
          ? `Para marcar outra vez: ${contact}.`
          : null
        : contact
          ? `Se não puder vir, avise-nos com antecedência: ${contact}.`
          : null;
    const lines = [
      hello,
      ...n.lines,
      ...(input.kind !== "booking_cancelled" && where ? [where] : []),
      ...(tail ? [tail] : []),
    ];
    const noticeFooter =
      "Recebe este email porque tem marcações na Rclinic. Para deixar de receber avisos, " +
      (portal ? "mude as preferências na área de cliente ou " : "") +
      "avise-nos na receção.";
    return {
      subject: n.subject,
      text: lines.join("\n\n") + `\n\n${noticeFooter}`,
      html: wrapHtml(n.title, lines.map(escapeHtml), escapeHtml(noticeFooter)),
    };
  }
  if (!input.startsAt) {
    return {
      subject: "Rclinic",
      text: hello,
      html: wrapHtml("Rclinic", [escapeHtml(hello)], footer),
    };
  }
  const d = dayParts(input.startsAt, input.now);
  const when = d.isToday
    ? `hoje (${d.long})`
    : d.isTomorrow
      ? `amanhã (${d.long})`
      : d.long;

  if (input.kind === "waitlist_offer") {
    const until = input.offerExpiresAt
      ? ` até às ${formatTime(new Date(input.offerExpiresAt))}`
      : "";
    const how = clinic.portalOpen
      ? `Confirme${until} na área de cliente: ${portal}/pilates`
      : `Confirme${until}${phone ? ` pelo telefone ${phone}` : " com a receção"}.`;
    const lines = [
      hello,
      `Abriu uma vaga na aula de ${when}, às ${d.time}.`,
      how,
    ];
    return {
      subject: `Vaga na aula de ${d.isToday ? "hoje" : d.short.replace("sab", "sáb")} às ${d.time}`,
      text: lines.join("\n\n") + `\n\n${footer}`,
      html: wrapHtml(
        "Abriu uma vaga",
        lines.map(escapeHtml),
        escapeHtml(footer),
      ),
    };
  }

  const what =
    input.kind === "class_reminder" ? "a sua aula" : "a sua consulta";
  const reply = input.replyUrl ?? null;
  const lines = [
    hello,
    `Lembramos ${what} ${when}, às ${d.time}.`,
    ...(where ? [where] : []),
    ...(reply ? [`Confirme que vem ou desmarque aqui: ${reply}`] : []),
    contact
      ? `Se não puder vir, avise-nos com antecedência: ${contact}.`
      : "Se não puder vir, avise-nos com antecedência.",
  ];
  const label = input.kind === "class_reminder" ? "aula" : "consulta";
  // No email em HTML o link é um botão (a linha de texto fica só na versão simples).
  const htmlLines = lines.map((l) =>
    reply && l.endsWith(reply)
      ? `<a href="${escapeHtml(reply)}" style="display:inline-block;background:#083050;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:12px">Confirmar ou desmarcar</a>`
      : escapeHtml(l),
  );
  return {
    subject: `Lembrete: ${label} ${d.isTomorrow ? "amanhã" : d.isToday ? "hoje" : d.short.replace("sab", "sáb")} às ${d.time}`,
    text: lines.join("\n\n") + `\n\n${footer}`,
    html: wrapHtml(`Lembrete da sua ${label}`, htmlLines, escapeHtml(footer)),
  };
}

export type PushMessage = { title: string; body: string; url: string };

/**
 * Notificação na app: curta e **sem dados de saúde** (aparece no ecrã bloqueado).
 * As da equipa também não levam o nome do cliente.
 */
export function renderPush(input: MessageInput): PushMessage {
  const det = input.details ?? null;
  if (input.kind === "test")
    return {
      title: "Rclinic",
      body: "Notificação de teste: as notificações estão a funcionar.",
      url: "/",
    };
  if (input.kind === "staff_alert")
    return {
      title: "Plataforma",
      body: "Houve um erro na plataforma. Veja em Definições → Pronto para arrancar?",
      url: "/definicoes/arranque#erros",
    };
  if (input.kind === "staff_booking" && det) {
    const d = dayParts(det.times[0], input.now);
    const at = `${shortDay(d)} às ${d.time}`;
    const old = det.old ? dayParts(det.old, input.now) : null;
    const body =
      det.what === "declined"
        ? `O cliente desmarcou pelo lembrete: ${at}.`
        : det.what === "cancelled"
          ? `Marcação online cancelada: ${at}.`
          : det.what === "changed"
            ? `Marcação online mudada${old ? ` de ${shortDay(old)} às ${old.time}` : ""} para ${at}.`
            : det.pending
              ? `Pedido de marcação online: ${at} (por confirmar).`
              : `Nova marcação online: ${at}.`;
    return { title: "Agenda", body, url: "/agenda" };
  }
  if (
    (input.kind === "booking_created" ||
      input.kind === "booking_changed" ||
      input.kind === "booking_cancelled") &&
    det
  ) {
    const n = noticeParts(input.kind, det, input.now);
    return { title: n.title, body: n.push, url: "/cliente" };
  }
  if (input.kind === "waitlist_offer" && input.startsAt) {
    const d = dayParts(input.startsAt, input.now);
    const until = input.offerExpiresAt
      ? ` Confirme até às ${formatTime(new Date(input.offerExpiresAt))}.`
      : "";
    return {
      title: "Vaga no Pilates",
      body: `Abriu uma vaga na aula de ${shortDay(d)} às ${d.time}.${until}`,
      url: "/cliente/pilates",
    };
  }
  if (
    (input.kind === "reminder" || input.kind === "class_reminder") &&
    input.startsAt
  ) {
    const d = dayParts(input.startsAt, input.now);
    const what = input.kind === "class_reminder" ? "aula" : "consulta";
    return {
      title: `Lembrete da sua ${what}`,
      body: `A sua ${what} é ${shortDay(d)} às ${d.time}.`,
      url: input.kind === "class_reminder" ? "/cliente/pilates" : "/cliente",
    };
  }
  return { title: "Rclinic", body: "Tem uma mensagem da Rclinic.", url: "/" };
}

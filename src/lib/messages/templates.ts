import { addDays, dateKeyOf, formatTime } from "@/lib/time/lisbon";
import { displayPhone, escapeHtml, toSmsText } from "./text";

export type MessageKind =
  "reminder" | "class_reminder" | "waitlist_offer" | "test";
export type MessageChannel = "sms" | "email";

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
    const tail = phone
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
  const lines = [
    hello,
    `Lembramos ${what} ${when}, às ${d.time}.`,
    ...(where ? [where] : []),
    contact
      ? `Se não puder vir, avise-nos com antecedência: ${contact}.`
      : "Se não puder vir, avise-nos com antecedência.",
  ];
  const label = input.kind === "class_reminder" ? "aula" : "consulta";
  return {
    subject: `Lembrete: ${label} ${d.isTomorrow ? "amanhã" : d.isToday ? "hoje" : d.short.replace("sab", "sáb")} às ${d.time}`,
    text: lines.join("\n\n") + `\n\n${footer}`,
    html: wrapHtml(
      `Lembrete da sua ${label}`,
      lines.map(escapeHtml),
      escapeHtml(footer),
    ),
  };
}

import type { Database } from "@/lib/supabase/database.types";

type E = Database["public"]["Enums"];
export type ConsentPurpose = E["consent_purpose"];
export type ConsentSource = E["consent_source"];
export type MessageStatus = E["message_status"];

export const PURPOSES: ConsentPurpose[] = [
  "reminders",
  "marketing_sms",
  "marketing_email",
  "surveys",
  "photos",
];

export const PURPOSE_LABEL: Record<ConsentPurpose, string> = {
  reminders: "Lembretes e avisos das marcações",
  marketing_sms: "Promoções e novidades por SMS",
  marketing_email: "Promoções e novidades por email",
  surveys: "Inquéritos de satisfação",
  photos: "Fotografias e vídeo (redes sociais)",
};

export const PURPOSE_HELP: Record<ConsentPurpose, string> = {
  reminders:
    "Lembrete na véspera, avisos quando a marcação é feita, mudada ou cancelada e vagas no Pilates. Ligado por omissão.",
  marketing_sms: "Só com autorização do cliente.",
  marketing_email: "Só com autorização do cliente.",
  surveys: "Perguntas depois da consulta, para melhorarmos.",
  photos: "Imagens do cliente na clínica, para o site ou redes sociais.",
};

export const SOURCE_LABEL: Record<ConsentSource, string> = {
  reception: "na receção",
  paper: "em papel",
  portal: "pelo próprio, na área de cliente",
  import: "importado",
  link: "pelo próprio, no link da mensagem",
};

export const KIND_LABEL: Record<E["message_kind"], string> = {
  reminder: "Lembrete de consulta",
  class_reminder: "Lembrete de aula",
  waitlist_offer: "Vaga no Pilates",
  test: "Teste",
  booking_created: "Marcação feita",
  booking_changed: "Marcação alterada",
  booking_cancelled: "Marcação cancelada",
  staff_booking: "Aviso à equipa (online)",
  staff_alert: "Aviso de erro da plataforma",
  campaign: "Campanha",
  survey: "Inquérito de satisfação",
  winback: "Convite para voltar",
  pilates_overdue: "Mensalidade por pagar",
};

export const STATUS_LABEL: Record<MessageStatus, string> = {
  queued: "À espera",
  sending: "A enviar",
  sent: "Enviada",
  failed: "Falhou",
  skipped: "Não enviada",
  test: "Modo de teste (não saiu)",
};

export const CHANNEL_LABEL: Record<E["message_channel"], string> = {
  sms: "SMS",
  email: "Email",
  push: "Notificação na app",
};

export type MessageSettingsInput = {
  remindersEnabled: boolean;
  daysBefore: string;
  sendTime: string;
  reminderSms: boolean;
  reminderEmail: boolean;
  reminderPilates: boolean;
  waitlistSms: boolean;
  waitlistEmail: boolean;
  smsSender: string;
  noticeEmail: boolean;
  pushClients: boolean;
  pushStaff: boolean;
  /** Especialidades e profissionais que NÃO enviam lembretes. */
  skipDisciplines: string[];
  skipStaff: string[];
  /** Inquérito de satisfação (por email, só a quem autorizou). */
  surveyEnabled?: boolean;
  surveyAfterFirst?: boolean;
  /** Dias sem vir e sem nada marcado; vazio = não enviar por isso. */
  surveyIdleDays?: string;
  /** Convite para voltar (por email, só a quem autorizou promoções por email). */
  winbackEnabled?: boolean;
  /** Meses sem vir e sem nada marcado (2 a 24). */
  winbackMonths?: string;
  /** Aviso da mensalidade do Pilates por pagar (por email, só a quem aceita avisos). */
  overdueEnabled?: boolean;
  /** Dias depois do dia limite do pagamento (1 a 60). */
  overdueDays?: string;
};

export type MessageSettingsRow = {
  reminders_enabled: boolean;
  reminder_days_before: number;
  reminder_send_time: string;
  reminder_sms: boolean;
  reminder_email: boolean;
  reminder_pilates: boolean;
  waitlist_sms: boolean;
  waitlist_email: boolean;
  sms_sender: string;
  notice_email: boolean;
  push_clients: boolean;
  push_staff: boolean;
  reminder_skip_disciplines: string[];
  reminder_skip_staff: string[];
  survey_enabled: boolean;
  survey_after_first: boolean;
  survey_idle_days: number | null;
  winback_enabled: boolean;
  winback_months: number;
  pilates_overdue_enabled: boolean;
  pilates_overdue_days: number;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uniq = (xs: unknown, ok: (x: string) => boolean) =>
  Array.isArray(xs)
    ? [
        ...new Set(
          xs.filter((x): x is string => typeof x === "string" && ok(x)),
        ),
      ].slice(0, 200)
    : [];

/** Valida as definições das mensagens (as mesmas regras da BD, com mensagens em PT). */
export function parseMessageSettings(
  v: MessageSettingsInput,
): { ok: true; row: MessageSettingsRow } | { ok: false; message: string } {
  const days = Number(v.daysBefore);
  if (!Number.isInteger(days) || days < 1 || days > 7)
    return {
      ok: false,
      message: "Os dias de antecedência têm de ser entre 1 e 7.",
    };
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(v.sendTime.trim());
  if (!m) return { ok: false, message: "Escreve a hora no formato 10:00." };
  const min = Number(m[1]) * 60 + Number(m[2]);
  if (min < 7 * 60 || min > 21 * 60)
    return {
      ok: false,
      message: "A hora de envio tem de ser entre as 07:00 e as 21:00.",
    };
  const sender = v.smsSender.trim();
  if (!/^[A-Za-z0-9]{3,11}$/.test(sender))
    return {
      ok: false,
      message:
        "O remetente do SMS tem de ter 3 a 11 letras ou números, sem espaços nem acentos.",
    };
  const idleText = (v.surveyIdleDays ?? "").trim();
  const idle = idleText === "" ? null : Number(idleText);
  if (idle !== null && (!Number.isInteger(idle) || idle < 7 || idle > 180))
    return {
      ok: false,
      message:
        "Os dias sem vir (inquérito) têm de ser entre 7 e 180, ou ficar em branco.",
    };
  const wbText = (v.winbackMonths ?? "").trim();
  const wbMonths = wbText === "" ? 6 : Number(wbText);
  if (!Number.isInteger(wbMonths) || wbMonths < 2 || wbMonths > 24)
    return {
      ok: false,
      message:
        "Os meses sem vir (convite para voltar) têm de ser entre 2 e 24.",
    };
  const odText = (v.overdueDays ?? "").trim();
  const odDays = odText === "" ? 5 : Number(odText);
  if (!Number.isInteger(odDays) || odDays < 1 || odDays > 60)
    return {
      ok: false,
      message:
        "Os dias depois do prazo (mensalidade por pagar) têm de ser entre 1 e 60.",
    };
  return {
    ok: true,
    row: {
      reminders_enabled: v.remindersEnabled,
      reminder_days_before: days,
      reminder_send_time: `${m[1]}:${m[2]}`,
      reminder_sms: v.reminderSms,
      reminder_email: v.reminderEmail,
      reminder_pilates: v.reminderPilates,
      waitlist_sms: v.waitlistSms,
      waitlist_email: v.waitlistEmail,
      sms_sender: sender,
      notice_email: v.noticeEmail === true,
      push_clients: v.pushClients === true,
      push_staff: v.pushStaff === true,
      reminder_skip_disciplines: uniq(v.skipDisciplines, (x) =>
        /^[a-z_]{2,30}$/.test(x),
      ),
      reminder_skip_staff: uniq(v.skipStaff, (x) => UUID.test(x)),
      survey_enabled: v.surveyEnabled === true,
      survey_after_first: v.surveyAfterFirst !== false,
      survey_idle_days: idle,
      winback_enabled: v.winbackEnabled === true,
      winback_months: wbMonths,
      pilates_overdue_enabled: v.overdueEnabled === true,
      pilates_overdue_days: odDays,
    },
  };
}

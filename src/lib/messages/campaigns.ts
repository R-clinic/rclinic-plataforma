import type { Database } from "@/lib/supabase/database.types";
import { CAMPAIGN_SMS_MAX, campaignSmsText } from "./templates";
import { smsParts } from "./text";

export type CampaignAudience = Database["public"]["Enums"]["campaign_audience"];
export type CampaignChannel = "sms" | "email";

export const AUDIENCES: CampaignAudience[] = [
  "all",
  "recent",
  "lapsed",
  "pilates",
];

export const AUDIENCE_LABEL: Record<CampaignAudience, string> = {
  all: "Todos os clientes",
  recent: "Vieram nos últimos meses",
  lapsed: "Não vêm há algum tempo",
  pilates: "Alunos de Pilates (lugar fixo)",
};

/** Descrição curta do filtro, ex.: "Não vêm há 6 meses". */
export function audienceText(a: CampaignAudience, months: number): string {
  if (a === "recent")
    return months === 1
      ? "Vieram no último mês"
      : `Vieram nos últimos ${months} meses`;
  if (a === "lapsed")
    return `Não vêm há ${months} ${months === 1 ? "mês" : "meses"}`;
  return AUDIENCE_LABEL[a];
}

export type CampaignInput = {
  name: string;
  channel: string;
  subject: string;
  body: string;
  audience: string;
  months: string;
};

export type CampaignRow = {
  name: string;
  channel: CampaignChannel;
  subject: string | null;
  body: string;
  audience: CampaignAudience;
  months: number;
};

/** Pior caso do SMS (nome comprido + link de saída), para contar as partes. */
export function smsPreview(body: string, appUrl: string) {
  const text = campaignSmsText(
    body,
    "Maximilianooooo",
    `${appUrl.replace(/\/$/, "")}/sair/0123456789abcdef`,
  );
  const full =
    campaignSmsText(body, "Maximilianooooo", null).length +
    ` Sair: ${appUrl.replace(/^https?:\/\//, "").replace(/\/$/, "")}/sair/0123456789abcdef`
      .length;
  return {
    text,
    length: full,
    parts: smsParts(text),
    tooLong: full > CAMPAIGN_SMS_MAX,
  };
}

export function parseCampaign(
  v: CampaignInput,
  appUrl: string,
): { ok: true; row: CampaignRow } | { ok: false; message: string } {
  const name = String(v.name ?? "").trim();
  const subject = String(v.subject ?? "").trim();
  const body = String(v.body ?? "")
    .replace(/\r\n/g, "\n")
    .trim();
  const months = Number(v.months);
  if (!name || name.length > 120)
    return { ok: false, message: "Dá um nome à campanha (até 120 letras)." };
  if (v.channel !== "sms" && v.channel !== "email")
    return { ok: false, message: "Escolhe SMS ou email." };
  if (!(AUDIENCES as string[]).includes(v.audience))
    return { ok: false, message: "Escolhe a quem enviar." };
  if (!body) return { ok: false, message: "Escreve o texto da mensagem." };
  if (body.length > 2000)
    return {
      ok: false,
      message: "O texto pode ter no máximo 2000 caracteres.",
    };
  if (v.channel === "email" && (!subject || subject.length > 150))
    return {
      ok: false,
      message: "Escreve o assunto do email (até 150 letras).",
    };
  if (v.channel === "sms" && smsPreview(body, appUrl).tooLong)
    return {
      ok: false,
      message:
        "Texto demasiado comprido para SMS (no máximo 3 SMS por cliente).",
    };
  if (
    (v.audience === "recent" || v.audience === "lapsed") &&
    (!Number.isInteger(months) || months < 1 || months > 36)
  )
    return { ok: false, message: "Os meses têm de ser entre 1 e 36." };
  return {
    ok: true,
    row: {
      name,
      channel: v.channel,
      subject: v.channel === "email" ? subject : null,
      body,
      audience: v.audience as CampaignAudience,
      months:
        Number.isInteger(months) && months >= 1 && months <= 36 ? months : 6,
    },
  };
}

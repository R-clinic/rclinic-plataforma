// Aviso de pack a acabar (melhoria n.º 3): poucas sessões por marcar ou prazo perto do fim.
// A equipa recebe a lista da BD (`client_pack_alerts`); o portal usa os mesmos limites
// sobre `portal_packs`. Só o nome do pack, números e datas (nada clínico).
import { formatDateKey } from "@/lib/time/format";

/** Sessões por marcar a partir das quais se avisa. */
export const PACK_ALERT_SESSIONS = 2;
/** Dias antes do fim do prazo a partir dos quais se avisa. */
export const PACK_ALERT_DAYS = 15;

export type PackState = {
  name: string;
  sessionsTotal: number;
  /** Sessões ainda por marcar. */
  remaining: number;
  /** Último dia do pack ("2026-12-31"); null = sem prazo. */
  expiresOn: string | null;
};

const daysUntil = (from: string, to: string) =>
  Math.round(
    (Date.parse(`${to.slice(0, 10)}T00:00:00Z`) -
      Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) /
      86_400_000,
  );

/** O que dizer sobre o pack (vazio = nada a avisar). `today` em "AAAA-MM-DD". */
export function packAlertText(p: PackState, today: string): string {
  const parts: string[] = [];
  if (p.remaining <= 0) parts.push("todas as sessões já usadas");
  else if (p.remaining <= PACK_ALERT_SESSIONS)
    parts.push(
      p.remaining === 1
        ? "resta 1 sessão por marcar"
        : `restam ${p.remaining} sessões por marcar`,
    );
  if (p.expiresOn && p.remaining > 0) {
    const days = daysUntil(today, p.expiresOn);
    if (days >= 0 && days <= PACK_ALERT_DAYS)
      parts.push(
        days === 0
          ? "acaba hoje"
          : days === 1
            ? "acaba amanhã"
            : `acaba a ${formatDateKey(p.expiresOn)} (faltam ${days} dias)`,
      );
  }
  return parts.length ? `${p.name}: ${parts.join(" e ")}` : "";
}

type Row = {
  client_id: string;
  name: string;
  sessions_total: number;
  remaining: number;
  expires_on: string | null;
};

/** Linhas da BD → avisos por cliente (já em texto). */
export function packAlertsByClient(
  rows: Row[] | null | undefined,
  today: string,
): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const r of rows ?? []) {
    const text = packAlertText(
      {
        name: r.name,
        sessionsTotal: r.sessions_total,
        remaining: r.remaining,
        expiresOn: r.expires_on,
      },
      today,
    );
    if (!text) continue;
    map.set(r.client_id, [...(map.get(r.client_id) ?? []), text]);
  }
  return map;
}

/** Texto para o cliente na área de cliente (vazio = nada a avisar). */
export function portalPackNotice(p: PackState, today: string): string {
  if (p.remaining <= 0)
    return "Já usou todas as sessões. Fale connosco para renovar.";
  const near = p.remaining <= PACK_ALERT_SESSIONS;
  const days = p.expiresOn ? daysUntil(today, p.expiresOn) : null;
  const soon = days !== null && days >= 0 && days <= PACK_ALERT_DAYS;
  if (!near && !soon) return "";
  if (soon && days !== null)
    return `O prazo acaba ${days === 0 ? "hoje" : days === 1 ? "amanhã" : `a ${formatDateKey(p.expiresOn!)}`}: marque as sessões que faltam.`;
  return "Está quase a acabar. Fale connosco para renovar.";
}

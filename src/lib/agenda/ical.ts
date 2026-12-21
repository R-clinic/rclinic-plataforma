/**
 * Agenda pessoal no calendário do telemóvel (iCal, RFC 5545): **só** «Ocupado» com o início e
 * o fim. Nunca nomes de clientes, serviços, salas ou notas (o link não tem sessão e os
 * calendários do Google/Apple guardam cópias).
 */

export type BusySlot = { id: string; starts_at: string; ends_at: string };

export const CALENDAR_TOKEN = /^[0-9a-f]{32}$/;
export const BUSY_TITLE = "Ocupado";

/** 2026-12-21T10:00:00Z → 20261221T100000Z */
export function icsDate(d: Date): string {
  return d
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}

/** Corpo do ficheiro .ics: linhas separadas por CRLF, como manda a norma. */
export function buildIcs(slots: BusySlot[], now: Date, host: string): string {
  const stamp = icsDate(now);
  const domain = host.replace(/[^a-z0-9.-]/gi, "") || "rclinic";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Rclinic//Agenda pessoal//PT",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Rclinic",
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
  ];
  for (const s of slots) {
    const start = new Date(s.starts_at);
    const end = new Date(s.ends_at);
    if (
      !/^[0-9a-f-]{36}$/i.test(s.id) ||
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      end <= start
    )
      continue;
    lines.push(
      "BEGIN:VEVENT",
      `UID:${s.id}@${domain}`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${icsDate(start)}`,
      `DTEND:${icsDate(end)}`,
      `SUMMARY:${BUSY_TITLE}`,
      "TRANSP:OPAQUE",
      "CLASS:PRIVATE",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

/** Endereços do link: https para copiar, webcal para abrir logo no calendário. */
export function feedUrls(base: string, token: string) {
  const https = `${base.replace(/\/$/, "")}/api/calendario/${token}.ics`;
  return { https, webcal: https.replace(/^https?:\/\//, "webcal://") };
}

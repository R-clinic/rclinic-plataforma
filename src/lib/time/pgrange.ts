/**
 * Lê um intervalo `tstzrange` tal como o Postgres o devolve em texto,
 * ex.: ["2026-11-25 16:37:49.07+00","2026-11-25 17:37:49+00")
 */
export function parseTstzRange(
  text: string,
): { start: Date; end: Date } | null {
  const m = /^[[(]"?([^",]+)"?,"?([^")\]]+)"?[\])]$/.exec(text.trim());
  if (!m) return null;
  const start = parsePgTimestamp(m[1]);
  const end = parsePgTimestamp(m[2]);
  if (!start || !end) return null;
  return { start, end };
}

/** "2026-11-25 16:37:49.073674+00" → Date (aceita também o formato ISO). */
export function parsePgTimestamp(s: string): Date | null {
  let iso = s.trim().replace(" ", "T");
  // Fuso "+00" ou "+0530" → "+00:00" / "+05:30"
  iso = iso.replace(
    /([+-]\d{2})(\d{2})?$/,
    (_, h: string, mm?: string) => `${h}:${mm ?? "00"}`,
  );
  // Microssegundos → milissegundos
  iso = iso.replace(/\.(\d{3})\d+/, ".$1");
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

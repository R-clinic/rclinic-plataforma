/**
 * Formatos de data e hora usados nos ecrãs, sempre em hora de Lisboa (o mesmo
 * no servidor e no navegador, para não haver diferenças nem erros de hidratação).
 * Para datas sem hora ("2026-12-02") usar `formatDateKey`.
 */

type When = Date | string | number;

function make(opts: Intl.DateTimeFormatOptions) {
  const f = new Intl.DateTimeFormat("pt-PT", {
    timeZone: "Europe/Lisbon",
    ...opts,
  });
  return (when: When) => f.format(when instanceof Date ? when : new Date(when));
}

/** "14:30" */
export const formatHour = make({ hour: "2-digit", minute: "2-digit" });

/** "02/12/2026" */
export const formatDate = make({
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/** "02/12/2026, 14:30" */
export const formatDateTime = make({
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** "02/12, 14:30" */
export const formatShortDateTime = make({
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

/** "quarta-feira, 2 de dezembro, 14:30" */
export const formatLongDateTime = make({
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
});

/** "2 de dezembro de 2026" */
export const formatFullDate = make({
  day: "numeric",
  month: "long",
  year: "numeric",
});

const dateKeyFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "UTC",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/** Data sem hora ("2026-12-02" ou o início de um timestamp) → "02/12/2026". */
export function formatDateKey(key: string): string {
  const [y, m, d] = key.slice(0, 10).split("-").map(Number);
  return dateKeyFmt.format(new Date(Date.UTC(y, m - 1, d)));
}

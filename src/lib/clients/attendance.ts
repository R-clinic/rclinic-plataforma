// Controlo de faltas: textos curtos para a agenda e a ficha do cliente.
// Os números vêm da BD (`client_attendance`): faltas (`no_show`) e desmarcações
// tardias (`cancelled_late`) nos últimos N meses (Definições → Portal).

export type Attendance = {
  noShows: number;
  lateCancels: number;
  months: number;
};

type Row = {
  client_id: string;
  no_shows: number;
  late_cancels: number;
  months: number;
};

/** Linhas da BD → mapa por cliente (só aparecem clientes com alguma falta). */
export function attendanceMap(rows: Row[] | null | undefined) {
  const map = new Map<string, Attendance>();
  for (const r of rows ?? [])
    map.set(r.client_id, {
      noShows: r.no_shows,
      lateCancels: r.late_cancels,
      months: r.months,
    });
  return map;
}

const times = (n: number) => (n === 1 ? "1 vez" : `${n} vezes`);

/**
 * «Faltou 3 vezes e desmarcou tarde 1 vez nos últimos 6 meses»; vazio = nada a avisar.
 */
export function attendanceText(a: Attendance | null | undefined): string {
  if (!a || (a.noShows <= 0 && a.lateCancels <= 0)) return "";
  const parts: string[] = [];
  if (a.noShows > 0) parts.push(`faltou ${times(a.noShows)}`);
  if (a.lateCancels > 0) parts.push(`desmarcou tarde ${times(a.lateCancels)}`);
  const what = parts.join(" e ");
  const period =
    a.months === 1 ? "no último mês" : `nos últimos ${a.months} meses`;
  return `${what.charAt(0).toUpperCase()}${what.slice(1)} ${period}`;
}

/** Etiqueta curta para o topo da ficha: «3 faltas · 1 desmarcação tarde (6 meses)». */
export function attendanceChip(a: Attendance | null | undefined): string {
  if (!a || (a.noShows <= 0 && a.lateCancels <= 0)) return "";
  const parts: string[] = [];
  if (a.noShows > 0)
    parts.push(a.noShows === 1 ? "1 falta" : `${a.noShows} faltas`);
  if (a.lateCancels > 0)
    parts.push(
      a.lateCancels === 1
        ? "1 desmarcação tarde"
        : `${a.lateCancels} desmarcações tarde`,
    );
  const period = a.months === 1 ? "último mês" : `${a.months} meses`;
  return `${parts.join(" · ")} (${period})`;
}

/** Aviso mais forte (vermelho) a partir de 2 faltas, ou quando já bloqueia online. */
export function attendanceSerious(
  a: Attendance | null | undefined,
  block: number | null = null,
): boolean {
  if (!a) return false;
  if (block !== null && a.noShows >= block) return true;
  return a.noShows >= 2;
}

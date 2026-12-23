/** Aviso de encerramento no site: junta os dias fechados seguidos e escreve-os por extenso. */

export type SiteClosure = { day: string; holiday: boolean };

const MONTHS = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

function parts(key: string) {
  const [y, m, d] = key.slice(0, 10).split("-").map(Number);
  return { y, m, d };
}

function nextDay(key: string): string {
  const { y, m, d } = parts(key);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

/** Dias seguidos juntam-se num intervalo. A lista tem de vir por ordem. */
export function closureRanges(
  days: SiteClosure[],
): { from: string; to: string }[] {
  const out: { from: string; to: string }[] = [];
  for (const { day } of days) {
    const last = out.at(-1);
    if (last && nextDay(last.to) === day) last.to = day;
    else out.push({ from: day, to: day });
  }
  return out;
}

/** «25 de dezembro», «24 e 25 de dezembro», «24 a 26 de dezembro», «31 de dezembro a 2 de janeiro». */
export function rangeText({ from, to }: { from: string; to: string }): string {
  const a = parts(from);
  const b = parts(to);
  if (from === to) return `${a.d} de ${MONTHS[a.m - 1]}`;
  // Dois dias seguidos: «24 e 25 de dezembro».
  const join = nextDay(from) === to ? "e" : "a";
  if (a.m === b.m && a.y === b.y)
    return `${a.d} ${join} ${b.d} de ${MONTHS[b.m - 1]}`;
  return `${a.d} de ${MONTHS[a.m - 1]} ${join} ${b.d} de ${MONTHS[b.m - 1]}`;
}

/** Frase do aviso (até 3 períodos), ou null sem dias fechados. */
export function closureNotice(days: SiteClosure[]): string | null {
  const ranges = closureRanges(days).slice(0, 3);
  if (!ranges.length) return null;
  const texts = ranges.map(rangeText);
  const list =
    texts.length === 1
      ? texts[0]
      : `${texts.slice(0, -1).join(", ")} e ${texts.at(-1)}`;
  const one = ranges.length === 1 && ranges[0].from === ranges[0].to;
  return `A clínica está fechada ${one ? "a" : "nos dias"} ${list}.`;
}

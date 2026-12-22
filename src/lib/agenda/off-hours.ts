import { isoWeekday } from "@/lib/time/lisbon";
import type { WorkingInterval } from "./types";

export type MinuteRange = { startMin: number; endMin: number };

/**
 * Partes do dia (entre `from` e `to`) em que nenhuma das pessoas trabalha, pelo horário
 * semanal. A agenda pinta-as de cinzento para se ver logo onde se pode marcar.
 * Sem horário nenhum nesse dia → o dia todo fica de fora. Sem pessoas → nada (não se sabe).
 */
export function offHours(
  workingHours: Record<string, WorkingInterval[]>,
  staffIds: string[],
  dateKey: string,
  from: number,
  to: number,
): MinuteRange[] {
  if (staffIds.length === 0 || to <= from) return [];
  const weekday = isoWeekday(dateKey);
  const working = staffIds
    .flatMap((id) => workingHours[id] ?? [])
    .filter((w) => w.weekday === weekday && w.endMin > w.startMin)
    .map((w) => ({
      startMin: Math.max(w.startMin, from),
      endMin: Math.min(w.endMin, to),
    }))
    .filter((w) => w.endMin > w.startMin)
    .sort((a, b) => a.startMin - b.startMin);

  const out: MinuteRange[] = [];
  let cursor = from;
  for (const w of working) {
    if (w.startMin > cursor) out.push({ startMin: cursor, endMin: w.startMin });
    cursor = Math.max(cursor, w.endMin);
  }
  if (cursor < to) out.push({ startMin: cursor, endMin: to });
  return out;
}

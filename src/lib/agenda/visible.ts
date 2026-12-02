import { DAY_END_MIN, DAY_START_MIN } from "./types";

type Span = { startMin: number; endMin: number };

/**
 * Horas visíveis na grelha: das 7:00 às 21:00, alargadas (à hora certa) para caber
 * o horário de quem trabalha mais cedo/tarde e as marcações que existam fora disso.
 */
export function visibleHours(spans: Iterable<Span>): {
  startMin: number;
  endMin: number;
} {
  let startMin = DAY_START_MIN;
  let endMin = DAY_END_MIN;
  for (const s of spans) {
    if (s.endMin <= s.startMin) continue;
    startMin = Math.min(startMin, Math.floor(s.startMin / 60) * 60);
    endMin = Math.max(endMin, Math.ceil(s.endMin / 60) * 60);
  }
  return { startMin: Math.max(0, startMin), endMin: Math.min(24 * 60, endMin) };
}

/**
 * Põe lado a lado as marcações que se sobrepõem numa coluna da agenda.
 * Cada grupo de marcações encadeadas partilha o mesmo número de "pistas".
 */
export type Span = { id: string; start: number; end: number };
export type Placed = {
  id: string;
  lane: number;
  lanes: number;
  /** Grupo de marcações encadeadas (sobrepostas) a que pertence. */
  group: number;
};

export function assignLanes(items: Span[]): Placed[] {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end);
  const result: Placed[] = [];
  let cluster: { id: string; lane: number }[] = [];
  let laneEnds: number[] = [];
  let clusterEnd = -Infinity;
  let group = 0;

  const flush = () => {
    const lanes = cluster.reduce((n, c) => Math.max(n, c.lane + 1), 0);
    for (const c of cluster)
      result.push({ id: c.id, lane: c.lane, lanes, group });
    group += 1;
    cluster = [];
    laneEnds = [];
  };

  for (const it of sorted) {
    if (cluster.length && it.start >= clusterEnd) flush();
    let lane = laneEnds.findIndex((end) => end <= it.start);
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = it.end;
    clusterEnd = cluster.length ? Math.max(clusterEnd, it.end) : it.end;
    cluster.push({ id: it.id, lane });
  }
  if (cluster.length) flush();
  return result;
}

/** Pista "+N": as marcações que não cabem num grupo. */
export type Overflow = {
  group: number;
  lane: number;
  lanes: number;
  ids: string[];
};

/**
 * Coluna estreita (semana) com muitas marcações à mesma hora: em vez de fatias
 * onde não se lê nada, ficam as que cabem e uma pista "+N" com as outras.
 * `maxLanes` = quantas pistas cabem (a última fica para o "+N").
 */
export function limitLanes(
  placed: Placed[],
  maxLanes: number,
): { shown: Placed[]; overflow: Overflow[] } {
  const max = Math.max(2, Math.floor(maxLanes));
  const shown: Placed[] = [];
  const hidden = new Map<number, string[]>();
  for (const p of placed) {
    if (p.lanes <= max) shown.push(p);
    else if (p.lane < max - 1) shown.push({ ...p, lanes: max });
    else hidden.set(p.group, [...(hidden.get(p.group) ?? []), p.id]);
  }
  const overflow = [...hidden].map(([group, ids]) => ({
    group,
    lane: max - 1,
    lanes: max,
    ids,
  }));
  return { shown, overflow };
}

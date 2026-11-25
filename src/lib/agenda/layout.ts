/**
 * Põe lado a lado as marcações que se sobrepõem numa coluna da agenda.
 * Cada grupo de marcações encadeadas partilha o mesmo número de "pistas".
 */
export type Span = { id: string; start: number; end: number };
export type Placed = { id: string; lane: number; lanes: number };

export function assignLanes(items: Span[]): Placed[] {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end);
  const result: Placed[] = [];
  let cluster: { id: string; lane: number }[] = [];
  let laneEnds: number[] = [];
  let clusterEnd = -Infinity;

  const flush = () => {
    const lanes = cluster.reduce((n, c) => Math.max(n, c.lane + 1), 0);
    for (const c of cluster) result.push({ id: c.id, lane: c.lane, lanes });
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

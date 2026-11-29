import {
  CLOSE_REASON_LABEL,
  type ClinicalEntry,
  type ClinicalEpisode,
  type CloseReason,
} from "./types";

/** Um acontecimento na linha do tempo do utente. */
export type TimelineEvent = {
  at: string;
  kind: "opened" | "assessment" | "reassessment" | "closed" | "reopened";
  episodeId: string | null;
  discipline: string;
  title: string;
  detail: string | null;
};

/** Uma linha por acompanhamento: períodos em que esteve aberto + marcas. */
export type TimelineLane = {
  episodeId: string | null;
  title: string;
  discipline: string;
  sessions: number;
  /** Períodos [início, fim]; fim null = ainda aberto. */
  spans: { from: string; to: string | null; reason: CloseReason | null }[];
  marks: TimelineEvent[];
};

export type Timeline = {
  first: string | null;
  lanes: TimelineLane[];
  events: TimelineEvent[];
};

const byTime = (a: { at: string }, b: { at: string }) =>
  a.at.localeCompare(b.at);

/**
 * Linha do tempo: quando veio pela 1.ª vez, cada acompanhamento (com alta ou
 * motivo de fim, e reaberturas), avaliações iniciais e reavaliações. As sessões
 * contam-se por acompanhamento (não aparecem uma a uma).
 */
export function buildTimeline(
  episodes: ClinicalEpisode[],
  entries: ClinicalEntry[],
  disciplineName: (id: string) => string = (id) => id,
): Timeline {
  const events: TimelineEvent[] = [];
  const lanes: TimelineLane[] = [];

  for (const ep of [...episodes].sort((a, b) =>
    a.opened_on.localeCompare(b.opened_on),
  )) {
    const base = {
      episodeId: ep.id,
      discipline: ep.discipline,
      title: ep.title,
    };
    events.push({ ...base, at: ep.opened_on, kind: "opened", detail: null });
    const spans: TimelineLane["spans"] = [];
    let from: string | null = ep.opened_on;
    const changes = [...(ep.events ?? [])].sort(byTime);
    for (const c of changes) {
      if (c.kind === "closed") {
        if (from) spans.push({ from, to: c.at, reason: c.reason });
        from = null;
      } else if (!from) from = c.at;
      events.push({
        ...base,
        at: c.at,
        kind: c.kind,
        detail:
          c.kind === "closed"
            ? [c.reason ? CLOSE_REASON_LABEL[c.reason] : null, c.note]
                .filter(Boolean)
                .join(" — ") || null
            : null,
      });
    }
    if (from) {
      // Fechado antes de haver histórico de mudanças: usa a data de fim.
      if (ep.closed_on && !changes.length) {
        spans.push({ from, to: ep.closed_on, reason: ep.close_reason });
        events.push({
          ...base,
          at: ep.closed_on,
          kind: "closed",
          detail: ep.close_reason ? CLOSE_REASON_LABEL[ep.close_reason] : null,
        });
      } else spans.push({ from, to: null, reason: null });
    }
    lanes.push({
      ...base,
      sessions: entries.filter(
        (e) => e.episode_id === ep.id && e.kind === "session",
      ).length,
      spans,
      marks: [],
    });
  }

  const loose: TimelineLane = {
    episodeId: null,
    title: "Sem acompanhamento",
    discipline: "",
    sessions: 0,
    spans: [],
    marks: [],
  };
  for (const e of entries) {
    const lane = lanes.find((l) => l.episodeId === e.episode_id) ?? loose;
    if (lane === loose && e.kind === "session") loose.sessions++;
    if (e.kind !== "assessment" && e.kind !== "reassessment") continue;
    const ev: TimelineEvent = {
      at: e.created_at,
      kind: e.kind,
      episodeId: lane.episodeId,
      discipline: lane.discipline || disciplineName(e.discipline_id),
      title: lane.episodeId ? lane.title : disciplineName(e.discipline_id),
      detail: e.data.clinical?.diagnosis_primary || null,
    };
    events.push(ev);
    lane.marks.push(ev);
  }
  if (loose.marks.length || loose.sessions) lanes.push(loose);
  for (const l of lanes) l.marks.sort(byTime);

  events.sort(byTime);
  const starts = [
    ...events.map((e) => e.at),
    ...entries.map((e) => e.appointment_at ?? e.created_at),
  ].sort();
  return { first: starts[0] ?? null, lanes, events };
}

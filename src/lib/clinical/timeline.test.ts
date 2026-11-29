import { describe, expect, it } from "vitest";
import { buildTimeline } from "./timeline";
import type { ClinicalEntry, ClinicalEpisode } from "./types";

const ep = (
  id: string,
  opened: string,
  patch: Partial<ClinicalEpisode> = {},
): ClinicalEpisode =>
  ({
    id,
    discipline_id: "physio",
    discipline: "Fisioterapia",
    title: `Problema ${id}`,
    opened_on: opened,
    closed_on: null,
    close_note: null,
    close_reason: null,
    events: [],
    ...patch,
  }) as ClinicalEpisode;

const entry = (
  kind: ClinicalEntry["kind"],
  at: string,
  episode: string | null,
  diagnosis?: string,
) =>
  ({
    id: `${kind}-${at}`,
    kind,
    discipline_id: "physio",
    episode_id: episode,
    created_at: at,
    appointment_at: null,
    data: diagnosis ? { clinical: { diagnosis_primary: diagnosis } } : {},
  }) as unknown as ClinicalEntry;

describe("linha do tempo", () => {
  it("1.ª vez, acompanhamentos com fim e reabertura, avaliações", () => {
    const t = buildTimeline(
      [
        ep("a", "2025-03-01", {
          closed_on: "2025-05-10",
          close_reason: "discharge",
        }),
        ep("b", "2026-01-10", {
          events: [
            {
              kind: "closed",
              reason: "no_shows",
              note: null,
              at: "2026-02-01T10:00:00Z",
              by: "Ana",
            },
            {
              kind: "reopened",
              reason: null,
              note: null,
              at: "2026-06-01T10:00:00Z",
              by: "Ana",
            },
          ],
        }),
      ],
      [
        entry("assessment", "2025-03-01T09:00:00Z", "a", "Entorse"),
        entry("session", "2025-03-08T09:00:00Z", "a"),
        entry("session", "2025-03-15T09:00:00Z", "a"),
        entry("reassessment", "2026-06-01T11:00:00Z", "b"),
        entry("note", "2024-12-01T09:00:00Z", null),
      ],
      () => "Fisioterapia",
    );
    expect(t.first).toBe("2024-12-01T09:00:00Z");
    expect(t.lanes.map((l) => l.episodeId)).toEqual(["a", "b"]);
    expect(t.lanes[0]).toMatchObject({
      sessions: 2,
      spans: [{ from: "2025-03-01", to: "2025-05-10", reason: "discharge" }],
    });
    expect(t.lanes[1].spans).toEqual([
      { from: "2026-01-10", to: "2026-02-01T10:00:00Z", reason: "no_shows" },
      { from: "2026-06-01T10:00:00Z", to: null, reason: null },
    ]);
    expect(t.events.map((e) => e.kind)).toEqual([
      "opened",
      "assessment",
      "closed",
      "opened",
      "closed",
      "reopened",
      "reassessment",
    ]);
    expect(t.events[1].detail).toBe("Entorse");
    expect(t.events[2].detail).toBe("Alta");
    expect(t.events[4].detail).toBe("Deixou de vir por faltas");
  });

  it("registos sem acompanhamento ficam numa linha à parte", () => {
    const t = buildTimeline(
      [],
      [entry("assessment", "2026-01-01T09:00:00Z", null)],
    );
    expect(t.lanes).toHaveLength(1);
    expect(t.lanes[0]).toMatchObject({ episodeId: null, spans: [] });
    expect(t.lanes[0].marks).toHaveLength(1);
  });

  it("ficha vazia", () => {
    expect(buildTimeline([], [])).toEqual({
      first: null,
      lanes: [],
      events: [],
    });
  });
});

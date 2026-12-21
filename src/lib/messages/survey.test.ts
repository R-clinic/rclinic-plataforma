import { describe, expect, it } from "vitest";
import {
  parseSurveyState,
  scoreBars,
  surveyResultText,
  surveySummary,
} from "./survey";

describe("surveySummary", () => {
  it("sem respostas", () => {
    expect(surveySummary([])).toMatchObject({
      total: 0,
      average: null,
      nps: null,
    });
  });
  it("média e índice de recomendação", () => {
    // 3 dão 10, 1 dá 8, 1 dá 4 → média 8,4; (3 − 1) / 5 = 40
    const s = surveySummary([
      { score: 10, n: 3 },
      { score: 8, n: 1 },
      { score: 4, n: 1 },
    ]);
    expect(s).toEqual({
      total: 5,
      average: 8.4,
      nps: 40,
      promoters: 3,
      detractors: 1,
    });
  });
});

describe("scoreBars", () => {
  it("dá as 11 notas", () => {
    const b = scoreBars([{ score: 9, n: 2 }]);
    expect(b).toHaveLength(11);
    expect(b[9]).toEqual({ score: 9, n: 2 });
    expect(b[0].n).toBe(0);
  });
});

describe("estados do link", () => {
  it("só aceita os conhecidos", () => {
    expect(parseSurveyState("open")).toBe("open");
    expect(parseSurveyState("x")).toBe("invalid");
    expect(surveyResultText("expired")).toContain("terminou");
  });
});

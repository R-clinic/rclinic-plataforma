import { describe, expect, it } from "vitest";
import {
  parseSurveyQuestionList,
  questionStatShare,
  questionStatText,
  parseSurveyQuestions,
  surveyPayload,
  surveyValue,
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

describe("perguntas e respostas", () => {
  const qs = parseSurveyQuestions([
    { id: "a", kind: "nps", label: "Recomendaria?", core: true },
    { id: "b", kind: "stars", label: "Tratado?" },
    { id: "c", kind: "yesno", label: "Voltaria?" },
    { id: "d", kind: "text", label: "Comentário" },
    { id: "e", kind: "outro", label: "x" },
    "lixo",
  ]);

  it("lê só perguntas válidas", () => {
    expect(qs.map((q) => q.id)).toEqual(["a", "b", "c", "d"]);
    expect(qs[0].core).toBe(true);
    expect(qs[1].core).toBe(false);
  });

  it("valida cada tipo", () => {
    expect(surveyValue("nps", 10)).toBe(10);
    expect(surveyValue("nps", 11)).toBeUndefined();
    expect(surveyValue("stars", 0)).toBeUndefined();
    expect(surveyValue("stars", 4.5)).toBeUndefined();
    expect(surveyValue("yesno", false)).toBe(false);
    expect(surveyValue("text", "   ")).toBeUndefined();
    expect(surveyValue("text", "  ok ")).toBe("ok");
  });

  it("a pergunta principal é obrigatória; as outras não", () => {
    expect(surveyPayload(qs, { b: 4 })).toBeNull();
    expect(surveyPayload(qs, { a: 9, b: 9, c: true, d: "" })).toEqual({
      a: 9,
      c: true,
    });
  });

  it("valida a lista das Definições", () => {
    const core = {
      id: "a",
      kind: "nps" as const,
      label: "Recomendaria?",
      active: false,
      core: true,
    };
    const r = parseSurveyQuestionList([
      core,
      {
        id: null,
        kind: "stars",
        label: "  Nova   pergunta ",
        active: true,
        core: false,
      },
    ]);
    expect(r.ok && r.rows[0].active).toBe(true);
    expect(r.ok && r.rows[1].label).toBe("Nova pergunta");
    expect(parseSurveyQuestionList([{ ...core, label: "ab" }]).ok).toBe(false);
    expect(
      parseSurveyQuestionList([
        {
          id: null,
          kind: "stars",
          label: "Sem a principal",
          active: true,
          core: false,
        },
      ]).ok,
    ).toBe(false);
  });
});

describe("resultados por pergunta", () => {
  it("mostra cada tipo à sua maneira", () => {
    expect(questionStatText("stars", 4.6)).toBe("4,6 de 5");
    expect(questionStatText("yesno", 92)).toBe("92% sim");
    expect(questionStatText("nps", 8.4)).toBe("8,4 de 10");
    expect(questionStatText("stars", null)).toBe("—");
  });
  it("barra entre 0 e 1", () => {
    expect(questionStatShare("stars", 1)).toBe(0);
    expect(questionStatShare("stars", 5)).toBe(1);
    expect(questionStatShare("yesno", 50)).toBe(0.5);
  });
});

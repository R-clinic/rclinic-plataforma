import { describe, expect, it } from "vitest";
import { cleanSections, parseEntry } from "./forms";
import {
  currentSections,
  defaultEntryKind,
  diagnosisHistory,
} from "./sections";
import type { ClinicalEntry } from "./types";

const e = (
  kind: ClinicalEntry["kind"],
  at: string,
  clinical?: ClinicalEntry["data"]["clinical"],
  episode = "ep1",
) =>
  ({
    id: at,
    kind,
    discipline_id: "physio",
    episode_id: episode,
    created_at: at,
    author: "Ana",
    data: clinical ? { clinical } : {},
  }) as unknown as ClinicalEntry;

describe("tipo por omissão", () => {
  it("avaliação inicial na 1.ª vez; depois registo de sessão", () => {
    expect(defaultEntryKind([], "physio", null)).toBe("assessment");
    const list = [e("assessment", "2026-10-01")];
    expect(defaultEntryKind(list, "physio", null)).toBe("session");
    expect(defaultEntryKind(list, "physio", "ep2")).toBe("assessment");
    expect(defaultEntryKind(list, "speech", null)).toBe("assessment");
  });
});

describe("diagnóstico e plano", () => {
  const list = [
    e("assessment", "2026-10-01", {
      diagnosis_primary: "Lombalgia",
      plan_sessions: 10,
    }),
    e("session", "2026-10-05"),
    e("reassessment", "2026-11-01", { diagnosis_primary: "Lombalgia" }),
    e("reassessment", "2026-11-20", {
      diagnosis_primary: "Lombalgia crónica",
      prognosis: "favorable",
    }),
  ];
  it("o mais recente para começar a reavaliação", () => {
    expect(currentSections(list, "physio", null)).toMatchObject({
      diagnosis_primary: "Lombalgia crónica",
      prognosis: "favorable",
      at: "2026-11-20",
    });
  });
  it("histórico só com mudanças", () => {
    expect(diagnosisHistory(list, "physio", null).map((h) => h.text)).toEqual([
      "Lombalgia",
      "Lombalgia crónica",
    ]);
  });
});

describe("limpeza das secções", () => {
  it("só campos preenchidos e válidos", () => {
    expect(
      cleanSections({
        diagnosis_primary: " Tendinopatia ",
        plan_sessions: "8",
        prognosis: "excelente",
        goals_short: "",
      }),
    ).toEqual({ diagnosis_primary: "Tendinopatia", plan_sessions: 8 });
    expect(cleanSections({})).toBeUndefined();
  });
  it("a avaliação inicial guarda anamnese e secções; um registo de sessão não", () => {
    const base = {
      body: "",
      painVas: null,
      bodyMap: [],
      fields: [],
      answers: {},
      templateName: null,
      anamnesis: {
        template_name: "Anamnese",
        fields: [{ id: "queixa", label: "Queixa", type: "textarea" }],
        answers: { queixa: "Dor" },
      },
      clinical: { diagnosis_primary: "Lombalgia" },
    };
    const a = parseEntry({ ...base, kind: "assessment" });
    expect(a.ok && a.value.data.anamnesis?.answers).toEqual({ queixa: "Dor" });
    expect(a.ok && a.value.data.clinical?.diagnosis_primary).toBe("Lombalgia");
    expect(parseEntry({ ...base, kind: "session" }).ok).toBe(false);
  });
});

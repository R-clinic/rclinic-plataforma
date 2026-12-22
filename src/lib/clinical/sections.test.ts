import { describe, expect, it } from "vitest";
import { cleanFields, cleanSections, parseEntry } from "./forms";
import {
  carriedAnswers,
  currentSections,
  defaultEntryKind,
  diagnosisHistory,
  fieldGroups,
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
    expect(defaultEntryKind(list, "physio", "ep1")).toBe("session");
    expect(defaultEntryKind(list, "physio", "ep2")).toBe("assessment");
    // Sem acompanhamento: o de outro problema não conta.
    expect(defaultEntryKind(list, "physio", null)).toBe("assessment");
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
    expect(currentSections(list, "physio", "ep2")).toBeNull();
    expect(currentSections(list, "physio", "ep1")).toMatchObject({
      diagnosis_primary: "Lombalgia crónica",
      prognosis: "favorable",
      at: "2026-11-20",
    });
  });
  it("histórico só com mudanças", () => {
    expect(diagnosisHistory(list, "physio", "ep1").map((h) => h.text)).toEqual([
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

describe("antecedentes trazidos da anamnese anterior", () => {
  it("só as perguntas marcadas e do mesmo modelo", () => {
    const fields = [
      { id: "queixa", label: "Queixa", type: "textarea" as const },
      {
        id: "medicacao",
        label: "Medicação",
        type: "textarea" as const,
        carry: true,
      },
    ];
    const old = {
      id: "a",
      kind: "assessment",
      discipline_id: "physio",
      episode_id: "ep1",
      created_at: "2025-03-12T10:00:00Z",
      author: "Ana",
      data: {
        anamnesis: {
          template_name: "Anamnese — Fisioterapia",
          fields,
          answers: { queixa: "Lombar", medicacao: "Ibuprofeno" },
        },
      },
    } as unknown as ClinicalEntry;
    expect(
      carriedAnswers([old], "physio", "Anamnese — Fisioterapia", fields),
    ).toEqual({
      answers: { medicacao: "Ibuprofeno" },
      from: "2025-03-12T10:00:00Z",
    });
    expect(carriedAnswers([old], "physio", "Outro", fields).from).toBeNull();
  });
});

describe("perguntas em destaque (alterações viscerais)", () => {
  const fields = cleanFields([
    { id: "queixa", label: "Queixas atuais", type: "textarea" },
    {
      id: "orgaos",
      label: "Alterações viscerais — órgãos",
      type: "multi",
      options: ["Fígado", "Rins"],
      highlight: true,
    },
    {
      id: "visceral",
      label: "Alterações viscerais",
      type: "textarea",
      highlight: true,
    },
    { id: "outra", label: "Outra", type: "text", highlight: "sim" },
  ]);

  it("o destaque fica guardado no modelo (só com true)", () => {
    expect(fields.map((f) => Boolean(f.highlight))).toEqual([
      false,
      true,
      true,
      false,
    ]);
  });

  it("perguntas em destaque seguidas ficam juntas numa caixa", () => {
    expect(
      fieldGroups(fields).map((g) => [g.highlight, g.fields.map((f) => f.id)]),
    ).toEqual([
      [false, ["queixa"]],
      [true, ["orgaos", "visceral"]],
      [false, ["outra"]],
    ]);
  });
});

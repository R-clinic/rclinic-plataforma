import { describe, expect, it } from "vitest";
import {
  answerText,
  cleanAnswers,
  cleanBodyMap,
  cleanFields,
  fieldId,
  parseEntry,
} from "./forms";

const fields = cleanFields([
  { id: "queixa", label: "Queixa", type: "textarea" },
  { id: "noturna", label: "Dor noturna", type: "yesno" },
  {
    id: "mec",
    label: "Mecanismo",
    type: "choice",
    options: ["Traumático", "Insidioso"],
  },
  {
    id: "zonas",
    label: "Zonas",
    type: "multi",
    options: ["Lombar", "Cervical"],
  },
  { id: "x y", label: "inválido", type: "text" },
  { id: "vazia", label: "Sem opções", type: "choice", options: [] },
]);

describe("campos do modelo", () => {
  it("descarta campos inválidos ou escolhas sem opções", () => {
    expect(fields.map((f) => f.id)).toEqual([
      "queixa",
      "noturna",
      "mec",
      "zonas",
    ]);
  });
  it("respostas no formato de cada tipo", () => {
    expect(
      cleanAnswers(fields, {
        queixa: "  dor  ",
        noturna: true,
        mec: "Outro",
        zonas: ["Lombar", "Joelho"],
        intruso: "x",
      }),
    ).toEqual({ queixa: "dor", noturna: true, zonas: ["Lombar"] });
  });
  it("identificador a partir da pergunta", () => {
    expect(fieldId("Dor à noite?", [])).toBe("dor_a_noite");
    expect(fieldId("Dor à noite?", ["dor_a_noite"])).toBe("dor_a_noite_2");
  });
  it("texto das respostas", () => {
    expect(answerText(true)).toBe("Sim");
    expect(answerText(["a", "b"])).toBe("a, b");
    expect(answerText(undefined)).toBe("—");
  });
});

describe("mapa do corpo", () => {
  it("só pontos válidos, limitados a 0–100", () => {
    expect(
      cleanBodyMap([
        { view: "front", x: 120, y: -3, label: " joelho " },
        { view: "side", x: 1, y: 1 },
        "x",
      ]),
    ).toEqual([{ view: "front", x: 100, y: 0, label: "joelho" }]);
  });
});

describe("parseEntry", () => {
  const base = {
    kind: "session",
    body: "Mobilização lombar",
    painVas: 4,
    bodyMap: [],
    fields: [],
    answers: {},
    templateName: null,
  };
  it("registo de sessão normal", () => {
    const r = parseEntry(base);
    expect(r.ok && r.value.painVas).toBe(4);
  });
  it("EVA de 0 a 10", () => {
    expect(parseEntry({ ...base, painVas: 11 }).ok).toBe(false);
    expect(parseEntry({ ...base, painVas: 0 }).ok).toBe(true);
  });
  it("vazio ou tipo inválido", () => {
    expect(parseEntry({ ...base, body: " ", painVas: null }).ok).toBe(false);
    expect(parseEntry({ ...base, kind: "discharge" }).ok).toBe(false);
  });
});

describe("campos em número", () => {
  const f = cleanFields([
    { id: "amp", label: "Amplitude", type: "number", unit: "graus" },
  ]);
  it("guarda a unidade e aceita vírgula decimal", () => {
    expect(f[0].unit).toBe("graus");
    expect(cleanAnswers(f, { amp: "92,5" })).toEqual({ amp: 92.5 });
    expect(cleanAnswers(f, { amp: "muito" })).toEqual({});
  });
  it("mostra o número com unidade", () => {
    expect(answerText(92.5, "graus")).toBe("92,5 graus");
  });
});

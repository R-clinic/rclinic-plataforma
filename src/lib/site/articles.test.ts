import { describe, expect, it } from "vitest";
import { articleBlocks, parseArticle, readingMinutes } from "./articles";

const ok = {
  title: "  Postura   ao computador ",
  summary: "Três ajustes simples ao posto de trabalho.",
  body: "Primeiro parágrafo com texto suficiente para passar o mínimo de caracteres.",
  disciplineId: "physio",
  publishedOn: "2026-12-23",
  isActive: true,
};

describe("parseArticle", () => {
  it("aceita e limpa", () => {
    const r = parseArticle(ok);
    expect(r.ok && r.row.title).toBe("Postura ao computador");
    expect(r.ok && r.row.discipline_id).toBe("physio");
  });
  it("geral sem especialidade", () => {
    const r = parseArticle({ ...ok, disciplineId: "" });
    expect(r.ok && r.row.discipline_id).toBeNull();
  });
  it("recusa curtos e datas inválidas", () => {
    expect(parseArticle({ ...ok, title: "Olá" }).ok).toBe(false);
    expect(parseArticle({ ...ok, summary: "curto" }).ok).toBe(false);
    expect(parseArticle({ ...ok, body: "pouco" }).ok).toBe(false);
    expect(parseArticle({ ...ok, publishedOn: "23/12/2026" }).ok).toBe(false);
  });
});

describe("articleBlocks", () => {
  it("parágrafos, subtítulos e listas", () => {
    const b = articleBlocks(
      "Linha um\ncontinua.\n\n## O que fazer\n- Pausas\n- Água\nDepois.\n\n<b>sem html</b>",
    );
    expect(b).toEqual([
      { kind: "p", text: "Linha um continua." },
      { kind: "h", text: "O que fazer" },
      { kind: "ul", items: ["Pausas", "Água"] },
      { kind: "p", text: "Depois." },
      { kind: "p", text: "<b>sem html</b>" },
    ]);
  });
});

describe("readingMinutes", () => {
  it("pelo menos 1", () => {
    expect(readingMinutes("uma palavra")).toBe(1);
    expect(readingMinutes(Array(600).fill("x").join(" "))).toBe(3);
  });
});

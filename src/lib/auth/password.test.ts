import { describe, expect, it } from "vitest";
import { passwordProblems } from "./password";

describe("passwordProblems", () => {
  it("aceita uma palavra-passe forte", () => {
    expect(passwordProblems("Fisioterapia2026")).toEqual([]);
  });

  it("explica o que falta", () => {
    expect(passwordProblems("curta1A")).toContain(
      "Tem de ter pelo menos 12 caracteres.",
    );
    expect(passwordProblems("semmaiusculas123")).toEqual([
      "Falta uma letra maiúscula.",
    ]);
    expect(passwordProblems("SEMMINUSCULAS123")).toEqual([
      "Falta uma letra minúscula.",
    ]);
    expect(passwordProblems("SemAlgarismosAqui")).toEqual([
      "Falta um algarismo.",
    ]);
  });

  it("rejeita mais de 72 caracteres", () => {
    expect(passwordProblems(`Aa1${"x".repeat(70)}`)).toContain(
      "Pode ter no máximo 72 caracteres.",
    );
  });
});

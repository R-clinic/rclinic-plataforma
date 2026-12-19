import { describe, expect, it } from "vitest";
import { isCurrent, staffLinks } from "./nav";

describe("staffLinks", () => {
  it("sem permissões: só o que é de toda a equipa", () => {
    expect(staffLinks([]).map((l) => l.label)).toEqual(["Agenda", "Ponto"]);
  });

  it("basta uma das permissões", () => {
    const labels = staffLinks(["payments.manage"]).map((l) => l.label);
    expect(labels).toContain("Pilates");
    expect(labels).toContain("Caixa");
    expect(labels).not.toContain("Clientes");
  });
});

describe("isCurrent", () => {
  it("acende nas páginas de dentro, não nas parecidas", () => {
    expect(isCurrent("/clientes/abc", "/clientes")).toBe(true);
    expect(isCurrent("/clientes", "/clientes")).toBe(true);
    expect(isCurrent("/clientes-x", "/clientes")).toBe(false);
  });
});

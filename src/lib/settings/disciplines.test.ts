import { describe, expect, it } from "vitest";
import { disciplineId, parseDiscipline } from "./disciplines";

describe("disciplineId", () => {
  it("tira acentos e espaços", () => {
    expect(disciplineId("Osteopatia Clínica", [])).toBe("osteopatia_clinica");
  });
  it("não repete um que já existe", () => {
    expect(disciplineId("Fisioterapia", ["fisioterapia"])).toBe(
      "fisioterapia_b",
    );
  });
});

describe("parseDiscipline", () => {
  it("etiqueta em maiúsculas", () => {
    const r = parseDiscipline({
      name: "Osteopatia",
      shortLabel: "osteo",
      description: "",
    });
    expect(r.ok && r.row).toEqual({
      name: "Osteopatia",
      short_label: "OSTEO",
      description: null,
      site_for_whom: null,
      site_approach: null,
    });
  });
  it("textos da página: arrumados e com limite", () => {
    const r = parseDiscipline({
      name: "Osteopatia",
      shortLabel: "OSTEO",
      description: "",
      forWhom: "  Dores  ",
      approach: "Primeiro.  \r\n\r\n\r\n\r\n  Depois.",
    });
    expect(r.ok && r.row.site_for_whom).toBe("Dores");
    expect(r.ok && r.row.site_approach).toBe("Primeiro.\n\nDepois.");
    expect(
      parseDiscipline({
        name: "Osteopatia",
        shortLabel: "OSTEO",
        description: "",
        approach: "x".repeat(2001),
      }).ok,
    ).toBe(false);
  });
  it("etiqueta inválida", () => {
    expect(
      parseDiscipline({ name: "Osteopatia", shortLabel: "O", description: "" })
        .ok,
    ).toBe(false);
    expect(
      parseDiscipline({
        name: "Osteopatia",
        shortLabel: "OSTEO1",
        description: "",
      }).ok,
    ).toBe(false);
  });
});

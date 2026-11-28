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
    });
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

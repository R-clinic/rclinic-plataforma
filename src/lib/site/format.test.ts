import { describe, expect, it } from "vitest";
import {
  formatPhonePt,
  paragraphs,
  promoUntil,
  specialtyPath,
  SPECIALTY_SLUG,
} from "./format";

describe("formatos do site", () => {
  it("telefone português em grupos de 3", () => {
    expect(formatPhonePt("+351234000000")).toBe("234 000 000");
    expect(formatPhonePt("+442079460958")).toBe("+442079460958");
    expect(formatPhonePt(null)).toBeNull();
  });
  it("data de fim de uma promoção", () => {
    expect(promoUntil("2026-12-31")).toBe("Até 31 de dezembro");
    expect(promoUntil(null)).toBeNull();
  });
  it("página de cada especialidade (o Pilates tem a sua)", () => {
    expect(specialtyPath("fisioterapia")).toBe("/especialidades/fisioterapia");
    expect(specialtyPath("pilates")).toBe("/pilates");
    expect(SPECIALTY_SLUG.test("terapia-da-fala")).toBe(true);
    expect(SPECIALTY_SLUG.test("../x")).toBe(false);
    expect(SPECIALTY_SLUG.test("Fisio")).toBe(false);
  });
  it("parágrafos separados por linhas em branco", () => {
    expect(paragraphs("Um\nainda um.\n\n  Dois  \n\n\n")).toEqual([
      "Um\nainda um.",
      "Dois",
    ]);
    expect(paragraphs(null)).toEqual([]);
  });
});

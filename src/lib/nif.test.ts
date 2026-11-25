import { describe, expect, it } from "vitest";
import { isValidNif, normalizeNif } from "./nif";

describe("isValidNif", () => {
  it.each([
    "123456789",
    "501442600",
    "PT123456789",
    "123 456 789",
    "123.456.789",
  ])("aceita %j", (nif) => expect(isValidNif(nif)).toBe(true));

  it.each([
    "123456780", // algarismo de controlo errado
    "123456798", // dois algarismos trocados
    "12345678", // 8 algarismos
    "1234567890", // 10 algarismos
    "023456789", // começa por 0
    "12345678a",
    "",
  ])("rejeita %j", (nif) => expect(isValidNif(nif)).toBe(false));
});

describe("normalizeNif", () => {
  it("tira espaços, pontos, hífenes e o prefixo PT", () => {
    expect(normalizeNif("PT 123.456-789")).toBe("123456789");
  });
});

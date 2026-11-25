import { describe, expect, it } from "vitest";
import { formatEuros, parseEurosToCents } from "./money";

// O formato pt-PT usa um espaço não separável antes do "€".
const nbsp = " ";

describe("formatEuros", () => {
  it("formata cêntimos em euros (pt-PT)", () => {
    expect(formatEuros(1250)).toBe(`12,50${nbsp}€`);
    expect(formatEuros(0)).toBe(`0,00${nbsp}€`);
    expect(formatEuros(5)).toBe(`0,05${nbsp}€`);
  });

  it("recusa valores não inteiros", () => {
    expect(() => formatEuros(12.5)).toThrow(TypeError);
  });
});

describe("parseEurosToCents", () => {
  it.each([
    ["12,50", 1250],
    ["12.5", 1250],
    ["12", 1200],
    [" 7,05 € ", 705],
    ["0,1", 10],
  ])("%j → %i cêntimos", (input, expected) => {
    expect(parseEurosToCents(input)).toBe(expected);
  });

  it.each(["", "abc", "12,505", "-5", "1.000,00"])("rejeita %j", (input) => {
    expect(parseEurosToCents(input)).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import {
  differenceText,
  differenceTone,
  expectedCash,
  parseClosingInfo,
  sumDenominations,
} from "./cash-closing";

describe("fecho de caixa", () => {
  it("lê a resposta da BD e ordena as formas (dinheiro primeiro)", () => {
    const info = parseClosingInfo({
      day: "2026-12-23",
      totals: { mbway: 4000, cash: 5500, xyz: 10 },
      cash_in: 5500,
      suggested_opening: 5000,
      closings: [
        {
          id: "a",
          opening: 5000,
          counted: 10000,
          difference: -500,
          reason: "Troco",
        },
      ],
      recent: [
        { day: "2026-12-22", difference: 0, counted: 9000, changed: true },
      ],
    });
    expect(info?.totals.map((t) => t.label)).toEqual([
      "Dinheiro",
      "MB WAY",
      "xyz",
    ]);
    expect(info?.cashIn).toBe(5500);
    expect(info?.closings[0].difference).toBe(-500);
    expect(info?.recent[0].changed).toBe(true);
    expect(parseClosingInfo(null)).toBeNull();
  });

  it("diferença em palavras", () => {
    expect(expectedCash(5000, 5500)).toBe(10500);
    expect(differenceText(0)).toBe("Certo");
    expect(differenceText(500)).toMatch(/^Sobram 5,00/);
    expect(differenceText(-250)).toMatch(/^Faltam 2,50/);
    expect(differenceTone(-1)).toBe("short");
  });

  it("soma notas e moedas, ignora o inválido", () => {
    expect(
      sumDenominations({ 5000: "2", 1000: 3, 50: "4", 1: "-2", 2: "1,5" }),
    ).toBe(13200);
    expect(sumDenominations({})).toBe(0);
  });
});

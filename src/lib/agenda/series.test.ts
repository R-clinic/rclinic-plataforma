import { describe, expect, it } from "vitest";
import { MAX_SERIES, seriesDates } from "./series";

describe("seriesDates", () => {
  it("todas as semanas até à data (inclusive)", () => {
    expect(seriesDates("2026-12-01", "weekly", "2026-12-22")).toEqual([
      "2026-12-01",
      "2026-12-08",
      "2026-12-15",
      "2026-12-22",
    ]);
  });
  it("de 2 em 2 semanas, atravessando o ano", () => {
    expect(seriesDates("2026-12-21", "biweekly", "2027-01-31")).toEqual([
      "2026-12-21",
      "2027-01-04",
      "2027-01-18",
    ]);
  });
  it("todos os meses", () => {
    expect(seriesDates("2026-12-05", "monthly", "2027-03-05")).toEqual([
      "2026-12-05",
      "2027-01-05",
      "2027-02-05",
      "2027-03-05",
    ]);
  });
  it("datas inválidas ou ao contrário", () => {
    expect(seriesDates("2026-12-05", "weekly", "2026-12-01")).toEqual([]);
    expect(seriesDates("x", "weekly", "2026-12-01")).toEqual([]);
  });
  it("no máximo 52", () => {
    expect(seriesDates("2026-01-01", "weekly", "2030-01-01")).toHaveLength(
      MAX_SERIES,
    );
  });
});

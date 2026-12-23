import { describe, expect, it } from "vitest";
import { closureNotice, closureRanges, rangeText } from "./closures";

const d = (day: string) => ({ day, holiday: false });

describe("closureRanges", () => {
  it("junta dias seguidos, também na mudança de mês e de ano", () => {
    expect(
      closureRanges([
        d("2026-12-24"),
        d("2026-12-25"),
        d("2026-12-31"),
        d("2027-01-01"),
        d("2027-01-03"),
      ]),
    ).toEqual([
      { from: "2026-12-24", to: "2026-12-25" },
      { from: "2026-12-31", to: "2027-01-01" },
      { from: "2027-01-03", to: "2027-01-03" },
    ]);
  });
});

describe("rangeText", () => {
  it("escreve por extenso", () => {
    expect(rangeText({ from: "2026-12-25", to: "2026-12-25" })).toBe(
      "25 de dezembro",
    );
    expect(rangeText({ from: "2026-12-24", to: "2026-12-25" })).toBe(
      "24 e 25 de dezembro",
    );
    expect(rangeText({ from: "2026-12-31", to: "2027-01-01" })).toBe(
      "31 de dezembro e 1 de janeiro",
    );
    expect(rangeText({ from: "2026-12-24", to: "2026-12-26" })).toBe(
      "24 a 26 de dezembro",
    );
    expect(rangeText({ from: "2026-12-31", to: "2027-01-02" })).toBe(
      "31 de dezembro a 2 de janeiro",
    );
  });
});

describe("closureNotice", () => {
  it("sem dias, sem aviso", () => {
    expect(closureNotice([])).toBeNull();
  });
  it("um dia", () => {
    expect(closureNotice([d("2026-12-25")])).toBe(
      "A clínica está fechada a 25 de dezembro.",
    );
  });
  it("vários períodos (no máximo 3)", () => {
    expect(
      closureNotice([
        d("2026-12-24"),
        d("2026-12-25"),
        d("2027-01-01"),
        d("2027-01-05"),
        d("2027-01-08"),
      ]),
    ).toBe(
      "A clínica está fechada nos dias 24 e 25 de dezembro, 1 de janeiro e 5 de janeiro.",
    );
  });
});

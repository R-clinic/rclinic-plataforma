import { describe, expect, it } from "vitest";
import { parsePgTimestamp, parseTstzRange } from "./pgrange";

describe("parsePgTimestamp", () => {
  it("formato do Postgres", () => {
    expect(
      parsePgTimestamp("2026-11-25 16:37:49.073674+00")?.toISOString(),
    ).toBe("2026-11-25T16:37:49.073Z");
    expect(parsePgTimestamp("2027-07-01 08:00:00+01")?.toISOString()).toBe(
      "2027-07-01T07:00:00.000Z",
    );
  });
  it("formato ISO", () => {
    expect(parsePgTimestamp("2026-11-25T10:00:00Z")?.toISOString()).toBe(
      "2026-11-25T10:00:00.000Z",
    );
  });
  it("texto inválido", () => {
    expect(parsePgTimestamp("ontem")).toBeNull();
  });
});

describe("parseTstzRange", () => {
  it("intervalo com aspas", () => {
    const r = parseTstzRange(
      '["2026-11-25 16:00:00+00","2026-11-25 18:30:00+00")',
    );
    expect(r?.start.toISOString()).toBe("2026-11-25T16:00:00.000Z");
    expect(r?.end.toISOString()).toBe("2026-11-25T18:30:00.000Z");
  });
  it("intervalo sem aspas", () => {
    const r = parseTstzRange("[2026-11-25T16:00:00Z,2026-11-26T00:00:00Z)");
    expect(r?.end.toISOString()).toBe("2026-11-26T00:00:00.000Z");
  });
  it("vazio ou inválido", () => {
    expect(parseTstzRange("empty")).toBeNull();
  });
});

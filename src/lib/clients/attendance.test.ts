import { describe, expect, it } from "vitest";
import {
  attendanceChip,
  attendanceMap,
  attendanceSerious,
  attendanceText,
} from "./attendance";

describe("controlo de faltas", () => {
  it("mapa por cliente", () => {
    const m = attendanceMap([
      { client_id: "a", no_shows: 2, late_cancels: 1, months: 6 },
    ]);
    expect(m.get("a")).toEqual({ noShows: 2, lateCancels: 1, months: 6 });
    expect(attendanceMap(null).size).toBe(0);
  });
  it("texto da agenda", () => {
    expect(attendanceText({ noShows: 3, lateCancels: 1, months: 6 })).toBe(
      "Faltou 3 vezes e desmarcou tarde 1 vez nos últimos 6 meses",
    );
    expect(attendanceText({ noShows: 1, lateCancels: 0, months: 1 })).toBe(
      "Faltou 1 vez no último mês",
    );
    expect(attendanceText({ noShows: 0, lateCancels: 2, months: 12 })).toBe(
      "Desmarcou tarde 2 vezes nos últimos 12 meses",
    );
    expect(attendanceText({ noShows: 0, lateCancels: 0, months: 6 })).toBe("");
    expect(attendanceText(undefined)).toBe("");
  });
  it("etiqueta da ficha", () => {
    expect(attendanceChip({ noShows: 1, lateCancels: 2, months: 6 })).toBe(
      "1 falta · 2 desmarcações tarde (6 meses)",
    );
    expect(attendanceChip({ noShows: 0, lateCancels: 0, months: 6 })).toBe("");
  });
  it("aviso forte a partir de 2 faltas ou do limite do bloqueio", () => {
    expect(attendanceSerious({ noShows: 1, lateCancels: 3, months: 6 })).toBe(
      false,
    );
    expect(attendanceSerious({ noShows: 2, lateCancels: 0, months: 6 })).toBe(
      true,
    );
    expect(
      attendanceSerious({ noShows: 1, lateCancels: 0, months: 6 }, 1),
    ).toBe(true);
    expect(attendanceSerious(null)).toBe(false);
  });
});

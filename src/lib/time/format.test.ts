import { describe, expect, it } from "vitest";
import {
  formatDate,
  formatDateKey,
  formatDateTime,
  formatFullDate,
  formatHour,
  formatLongDateTime,
  formatShortDateTime,
} from "./format";

describe("formatos de data (hora de Lisboa)", () => {
  // 23:30 em UTC no verão = 00:30 do dia seguinte em Lisboa.
  const summer = "2026-07-14T23:30:00Z";
  const winter = new Date("2026-12-02T14:05:00Z");

  it("usa a hora de Lisboa, também na mudança de dia", () => {
    expect(formatHour(summer)).toBe("00:30");
    expect(formatDate(summer)).toBe("15/07/2026");
    expect(formatHour(winter)).toBe("14:05");
  });

  it("formatos com data e hora", () => {
    expect(formatDateTime(winter)).toBe("02/12/2026, 14:05");
    expect(formatShortDateTime(winter)).toBe("02/12, 14:05");
    expect(formatLongDateTime(winter)).toMatch(
      /^quarta-feira, 2 de dezembro.*14:05$/,
    );
    expect(formatFullDate(winter)).toBe("2 de dezembro de 2026");
  });

  it("datas sem hora não mudam de dia", () => {
    expect(formatDateKey("2026-12-02")).toBe("02/12/2026");
    expect(formatDateKey("2026-03-29")).toBe("29/03/2026");
  });
});

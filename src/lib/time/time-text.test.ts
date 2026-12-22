import { describe, expect, it } from "vitest";
import { parseTimeText } from "./time-text";

describe("parseTimeText", () => {
  it("aceita as formas habituais de escrever horas", () => {
    expect(parseTimeText("9")).toBe("09:00");
    expect(parseTimeText("14")).toBe("14:00");
    expect(parseTimeText("930")).toBe("09:30");
    expect(parseTimeText("0930")).toBe("09:30");
    expect(parseTimeText("9:30")).toBe("09:30");
    expect(parseTimeText("09h30")).toBe("09:30");
    expect(parseTimeText("9h")).toBe("09:00");
    expect(parseTimeText("14.15")).toBe("14:15");
    expect(parseTimeText("9:3")).toBe("09:30");
    expect(parseTimeText(" 18:45 ")).toBe("18:45");
    expect(parseTimeText("0:00")).toBe("00:00");
  });
  it("recusa o que não é hora (sem AM/PM)", () => {
    expect(parseTimeText("")).toBeNull();
    expect(parseTimeText("24:00")).toBeNull();
    expect(parseTimeText("9:60")).toBeNull();
    expect(parseTimeText("2pm")).toBeNull();
    expect(parseTimeText("12345")).toBeNull();
    expect(parseTimeText("ab")).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { cleanVideoUrl, doseText, parsePlanItems } from "./exercises";

describe("parsePlanItems", () => {
  it("aceita um plano normal", () => {
    const r = parsePlanItems([
      { name: "Ponte", sets: "3", reps: 10, frequency: " diário " },
    ]);
    expect(r.ok && r.items[0]).toMatchObject({
      sets: 3,
      reps: 10,
      frequency: "diário",
    });
  });
  it("erros explicados", () => {
    expect(parsePlanItems([]).ok).toBe(false);
    expect(parsePlanItems([{ name: "Ponte", sets: 50 }]).ok).toBe(false);
    expect(
      parsePlanItems([{ name: "Ponte", video_url: "http://x.pt/v" }]).ok,
    ).toBe(false);
  });
});

describe("vídeo e dose", () => {
  it("só https", () => {
    expect(cleanVideoUrl("https://youtu.be/abc")).toBe("https://youtu.be/abc");
    expect(cleanVideoUrl("javascript:alert(1)")).toBe(false);
    expect(cleanVideoUrl("")).toBeNull();
  });
  it("texto da dose", () => {
    expect(
      doseText({ sets: 3, reps: 10, hold_seconds: 20, frequency: "2x/dia" }),
    ).toBe("3 × 10 · manter 20 s · 2x/dia");
  });
});

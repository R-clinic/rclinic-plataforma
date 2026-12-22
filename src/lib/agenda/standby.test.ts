import { describe, expect, it } from "vitest";
import { isStandby, standbyText, statusLabel } from "./standby";

describe("marcações em stand-by", () => {
  const at = "2026-12-22T17:40:00Z";
  it("só conta com «Por confirmar» e a hora do stand-by", () => {
    expect(isStandby({ status: "pending", standbyAt: at })).toBe(true);
    expect(isStandby({ status: "pending", standbyAt: null })).toBe(false);
    expect(isStandby({ status: "confirmed", standbyAt: at })).toBe(false);
  });
  it("mostra «Stand-by» em vez de «Por confirmar»", () => {
    expect(statusLabel({ status: "pending", standbyAt: at })).toBe("Stand-by");
    expect(statusLabel({ status: "pending", standbyAt: null })).toBe(
      "Por confirmar",
    );
    expect(statusLabel({ status: "arrived", standbyAt: null })).toBe("Chegou");
  });
  it("diz desde quando e que nada foi enviado", () => {
    expect(standbyText({ status: "pending", standbyAt: at })).toBe(
      "Em stand-by desde 22/12, 17:40 · nada foi enviado ao cliente",
    );
    expect(standbyText({ status: "confirmed", standbyAt: null })).toBeNull();
  });
});

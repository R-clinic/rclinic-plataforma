import { describe, expect, it } from "vitest";
import {
  REPLY_CODE,
  cancelWarning,
  parseReplyState,
  replyResultText,
} from "./reply";

describe("link do lembrete", () => {
  it("só aceita códigos de 16 algarismos hexadecimais", () => {
    expect(REPLY_CODE.test("0123456789abcdef")).toBe(true);
    expect(REPLY_CODE.test("0123456789ABCDEF")).toBe(false);
    expect(REPLY_CODE.test("0123")).toBe(false);
  });

  it("estado desconhecido = inválido", () => {
    expect(parseReplyState("confirmed")).toBe("confirmed");
    expect(parseReplyState("apagada")).toBe("invalid");
    expect(parseReplyState(null)).toBe("invalid");
  });

  it("avisa quando desmarcar fica registado como tarde", () => {
    expect(cancelWarning(true, 12)).toContain("menos de 12 horas");
    expect(cancelWarning(false, 12)).not.toContain("tarde");
  });

  it("textos de resultado sem dados da consulta", () => {
    for (const s of ["confirmed", "cancelled", "past", "invalid"] as const)
      expect(replyResultText(s)).not.toMatch(/fisio|pilates|psico/i);
  });
});

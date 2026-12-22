import { describe, expect, it } from "vitest";
import {
  REPLY_CODE,
  cancelWarning,
  parseReplyState,
  parseReplyWhat,
  reminderReplyUrl,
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

  it("aulas de Pilates: reposição a tempo, sem reposição tarde", () => {
    expect(parseReplyWhat("class")).toBe("class");
    expect(parseReplyWhat("outra")).toBe("appointment");
    expect(cancelWarning(false, 24, "class", true)).toContain("reposição");
    expect(cancelWarning(false, 24, "class", false)).not.toContain("reposição");
    expect(cancelWarning(true, 24, "class", false)).toContain(
      "menos de 24 horas",
    );
    expect(replyResultText("cancelled", "class")).toContain("aula");
    expect(replyResultText("past", "class")).toContain("da aula");
    expect(replyResultText("past")).toContain("da consulta");
  });

  it("link nos lembretes de consulta e de aula", () => {
    const c = "0123456789abcdef";
    expect(reminderReplyUrl("reminder", c, "https://x.pt")).toBe(
      "https://x.pt/r/0123456789abcdef",
    );
    expect(reminderReplyUrl("class_reminder", c, "https://x.pt")).toBe(
      "https://x.pt/r/0123456789abcdef",
    );
    expect(reminderReplyUrl("survey", c, "https://x.pt")).toBeNull();
    expect(reminderReplyUrl("class_reminder", null, "https://x.pt")).toBeNull();
  });
});

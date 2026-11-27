import { describe, expect, it } from "vitest";
import {
  cookieOptionsFor,
  IDLE_LIMIT_MS,
  parseKind,
  sessionDecision,
} from "./session-policy";

const now = Date.UTC(2026, 10, 27, 12, 0, 0);

describe("sessionDecision", () => {
  it("sem registo começa a contar", () => {
    expect(sessionDecision({ kind: "staff", seen: undefined, now })).toBe(
      "touch",
    );
    expect(sessionDecision({ kind: "staff", seen: "abc", now })).toBe("touch");
  });
  it("equipa: termina ao fim de 1 hora sem uso", () => {
    expect(
      sessionDecision({ kind: "staff", seen: String(now - 30 * 1000), now }),
    ).toBe("ok");
    expect(
      sessionDecision({
        kind: "staff",
        seen: String(now - 10 * 60 * 1000),
        now,
      }),
    ).toBe("touch");
    expect(
      sessionDecision({
        kind: "staff",
        seen: String(now - IDLE_LIMIT_MS.staff - 1),
        now,
      }),
    ).toBe("expired");
  });
  it("clientes: 30 dias", () => {
    expect(
      sessionDecision({
        kind: "client",
        seen: String(now - 2 * 60 * 60 * 1000),
        now,
      }),
    ).toBe("touch");
    expect(
      sessionDecision({
        kind: "client",
        seen: String(now - 31 * 24 * 60 * 60 * 1000),
        now,
      }),
    ).toBe("expired");
  });
  it("relógio para trás recomeça", () => {
    expect(
      sessionDecision({
        kind: "staff",
        seen: String(now + 60 * 60 * 1000),
        now,
      }),
    ).toBe("touch");
  });
});

describe("cookieOptionsFor", () => {
  it("equipa: cookies sem prazo (acabam ao fechar o navegador)", () => {
    expect(cookieOptionsFor("staff", { maxAge: 400, path: "/" })).toEqual({
      path: "/",
    });
  });
  it("apagar continua a apagar", () => {
    expect(cookieOptionsFor("staff", { maxAge: 0, path: "/" })).toEqual({
      maxAge: 0,
      path: "/",
    });
  });
  it("clientes: sem alterações", () => {
    expect(cookieOptionsFor("client", { maxAge: 400 })).toEqual({
      maxAge: 400,
    });
  });
  it("parseKind", () => {
    expect([
      parseKind("staff"),
      parseKind("client"),
      parseKind("x"),
      parseKind(undefined),
    ]).toEqual(["staff", "client", null, null]);
  });
});

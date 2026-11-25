import { describe, expect, it } from "vitest";
import { isProtectedPath, safeNext } from "./routes";

describe("isProtectedPath", () => {
  it.each([
    "/agenda",
    "/agenda/semana",
    "/clientes/123",
    "/definicoes",
    "/equipa",
  ])("%s é da equipa", (p) => expect(isProtectedPath(p)).toBe(true));
  it.each(["/", "/entrar", "/agendas", "/marcar", "/manifest.webmanifest"])(
    "%s é público",
    (p) => expect(isProtectedPath(p)).toBe(false),
  );
});

describe("safeNext", () => {
  it("aceita caminhos internos", () => {
    expect(safeNext("/clientes/1")).toBe("/clientes/1");
    expect(safeNext("/agenda?dia=2026-11-26")).toBe("/agenda?dia=2026-11-26");
  });

  it.each([
    null,
    undefined,
    "",
    "https://exemplo.com",
    "//exemplo.com",
    "/\\exemplo.com",
    "javascript:alert(1)",
    "agenda",
    "/entrar",
    "/entrar/codigo",
  ])("rejeita %j e volta à agenda", (n) => {
    expect(safeNext(n)).toBe("/agenda");
  });
});

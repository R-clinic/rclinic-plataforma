import { describe, expect, it } from "vitest";
import { authErrorMessage, GENERIC_AUTH_ERROR } from "./errors";

describe("authErrorMessage", () => {
  it("traduz erros conhecidos", () => {
    expect(authErrorMessage({ code: "invalid_credentials" })).toBe(
      "Email ou palavra-passe incorretos.",
    );
    expect(authErrorMessage({ code: "mfa_verification_failed" })).toMatch(
      /Código errado/,
    );
  });

  it("não revela se o email existe (email por confirmar = credenciais erradas)", () => {
    expect(authErrorMessage({ code: "email_not_confirmed" })).toBe(
      authErrorMessage({ code: "invalid_credentials" }),
    );
  });

  it("trata limites de tentativas pelo estado HTTP", () => {
    expect(authErrorMessage({ status: 429 })).toMatch(/Demasiadas tentativas/);
  });

  it("explica quando o email não pôde ser enviado", () => {
    expect(
      authErrorMessage({ code: "email_address_not_authorized", status: 400 }),
    ).toMatch(/enviar o email/);
    expect(
      authErrorMessage({
        status: 500,
        message: "Error sending magic link email",
      }),
    ).toMatch(/enviar o email/);
  });

  it("usa uma mensagem genérica para o resto (sem detalhes técnicos)", () => {
    expect(
      authErrorMessage({ code: "unexpected_failure", message: "stack trace…" }),
    ).toBe(GENERIC_AUTH_ERROR);
    expect(authErrorMessage(null)).toBe(GENERIC_AUTH_ERROR);
  });
});

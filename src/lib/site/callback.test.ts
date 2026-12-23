import { describe, expect, it } from "vitest";
import {
  callbackAttemptsText,
  callbackError,
  parseCallbackForm,
} from "./callback";

describe("parseCallbackForm", () => {
  it("aceita nome, telemóvel português e altura", () => {
    expect(
      parseCallbackForm({
        name: "  Maria   Silva ",
        phone: "912 345 678",
        preferred: "afternoon",
        consent: "on",
      }),
    ).toEqual({
      ok: true,
      value: {
        name: "Maria Silva",
        phone: "+351912345678",
        preferred: "afternoon",
        consent: true,
      },
    });
  });
  it("altura desconhecida = a qualquer hora", () => {
    const r = parseCallbackForm({
      name: "Rui",
      phone: "+351912345678",
      preferred: "noite",
      consent: true,
    });
    expect(r.ok && r.value.preferred).toBe("any");
  });
  it("recusa sem nome, telemóvel inválido ou sem autorização", () => {
    expect(
      parseCallbackForm({ name: "R", phone: "912345678", consent: true }).ok,
    ).toBe(false);
    expect(
      parseCallbackForm({ name: "Rui", phone: "123", consent: true }).ok,
    ).toBe(false);
    expect(parseCallbackForm({ name: "Rui", phone: "912345678" }).ok).toBe(
      false,
    );
  });
});

describe("textos", () => {
  it("erros da base de dados", () => {
    expect(callbackError("callback_duplicate")).toContain("Já recebemos");
    expect(callbackError(undefined)).toContain("Não foi possível");
  });
  it("tentativas", () => {
    expect(callbackAttemptsText(0)).toBeNull();
    expect(callbackAttemptsText(1)).toBe("1 tentativa sem resposta");
    expect(callbackAttemptsText(3)).toBe("3 tentativas sem resposta");
  });
});

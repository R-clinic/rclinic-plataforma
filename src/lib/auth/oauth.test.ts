import { describe, expect, it } from "vitest";
import { isOAuthProvider, parseOAuthProviders } from "./oauth";

describe("parseOAuthProviders", () => {
  it("sem variável não mostra nenhum", () => {
    expect(parseOAuthProviders(undefined)).toEqual([]);
    expect(parseOAuthProviders("")).toEqual([]);
  });
  it("aceita maiúsculas, espaços e ignora o desconhecido", () => {
    expect(parseOAuthProviders(" Apple ,google,facebook,google")).toEqual([
      "google",
      "apple",
    ]);
  });
});

describe("isOAuthProvider", () => {
  it("só google e apple", () => {
    expect(isOAuthProvider("google")).toBe(true);
    expect(isOAuthProvider("github")).toBe(false);
    expect(isOAuthProvider(undefined)).toBe(false);
  });
});

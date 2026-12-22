import { describe, expect, it } from "vitest";
import {
  buildReport,
  cleanDigest,
  cleanName,
  fingerprintOf,
  ignoreBrowserError,
  routeFromPath,
  scrubMessage,
} from "./errors";

describe("scrubMessage", () => {
  it("tira valores entre aspas e parênteses (onde o Postgres põe os dados)", () => {
    expect(
      scrubMessage(
        'duplicate key value violates unique constraint "clients_email_key" Key (email)=(ana@x.pt) already exists.',
      ),
    ).toBe(
      "duplicate key value violates unique constraint … Key (…)=(…) already exists.",
    );
  });
  it("tira emails, números, telefones, ids e endereços", () => {
    const m = scrubMessage(
      "Falhou para joao.silva@mail.pt +351 912 345 678 id 3f2a1b4c-1111-2222-3333-444455556666 em https://x.pt/clientes/1?q=Ana NIF 123456789",
    )!;
    expect(m).not.toMatch(/joao|912|3f2a|x\.pt|123456789|Ana/);
    expect(m).toContain("<email>");
    expect(m).toContain("<endereço>");
  });
  it("tira códigos compridos (tokens)", () => {
    expect(scrubMessage("token abcdefghijklmnopqrstuvwxyzABCD inválido")).toBe(
      "token <código> inválido",
    );
  });
  it("vazio → null e corta a 300", () => {
    expect(scrubMessage("")).toBeNull();
    expect(scrubMessage(null)).toBeNull();
    expect(scrubMessage("a ".repeat(400))!.length).toBeLessThanOrEqual(300);
  });
});

describe("routeFromPath", () => {
  it("tira a pesquisa e troca ids por [id]", () => {
    expect(
      routeFromPath(
        "/clientes/3f2a1b4c-1111-2222-3333-444455556666/clinica?separador=conta#x",
      ),
    ).toBe("/clientes/[id]/clinica");
    expect(routeFromPath("/r/AbC123xyz")).toBe("/r/[id]");
    expect(routeFromPath("/pagar/abcdefghijklmnopqrstuvwxyz")).toBe(
      "/pagar/[id]",
    );
    expect(routeFromPath("/agenda")).toBe("/agenda");
    expect(routeFromPath("")).toBe("?");
    expect(routeFromPath("/?q=1")).toBe("/");
  });
});

describe("nome, código e impressão digital", () => {
  it("só aceita nomes e códigos com a forma certa", () => {
    expect(cleanName("TypeError")).toBe("TypeError");
    expect(cleanName("Erro com espaço")).toBeNull();
    expect(cleanDigest("1234567890")).toBe("1234567890");
    expect(cleanDigest("<script>")).toBeNull();
    expect(cleanDigest(42)).toBeNull();
  });
  it("o mesmo erro dá a mesma impressão digital; outro sítio dá outra", () => {
    const a = fingerprintOf(["server", "/agenda", "TypeError", "x"]);
    expect(a).toMatch(/^[0-9a-f]{8}$/);
    expect(fingerprintOf(["server", "/agenda", "TypeError", "x"])).toBe(a);
    expect(fingerprintOf(["server", "/caixa", "TypeError", "x"])).not.toBe(a);
  });
  it("buildReport junta tudo já limpo", () => {
    const r = buildReport({
      source: "browser",
      route: "/cliente",
      name: "Error",
      message: 'Falhou "Maria"',
      digest: "abc",
    });
    expect(r).toMatchObject({
      source: "browser",
      route: "/cliente",
      name: "Error",
      message: "Falhou …",
      digest: "abc",
    });
    // Erros iguais com valores diferentes juntam-se na mesma linha.
    expect(
      buildReport({
        source: "browser",
        route: "/cliente",
        message: 'Falhou "Rui"',
      }).fingerprint,
    ).toBe(
      buildReport({
        source: "browser",
        route: "/cliente",
        message: 'Falhou "Ana"',
      }).fingerprint,
    );
  });
});

describe("ignoreBrowserError", () => {
  it("ignora o ruído dos navegadores e extensões", () => {
    expect(ignoreBrowserError("Script error.")).toBe(true);
    expect(ignoreBrowserError("ResizeObserver loop limit exceeded")).toBe(true);
    expect(ignoreBrowserError("at chrome-extension://abc/x.js")).toBe(true);
    expect(ignoreBrowserError("")).toBe(true);
    expect(ignoreBrowserError("x is not a function")).toBe(false);
  });
});

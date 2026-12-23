import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  checkPhotoBytes,
  fitWithin,
  jpegSize,
  parseAlt,
  photoErrorMessage,
  photoUrl,
} from "./photos";

const fixture = (name: string) =>
  new Uint8Array(readFileSync(join(__dirname, "../../../e2e/fixtures", name)));

describe("fitWithin", () => {
  it("reduz o lado maior a 1600 px, mantendo a proporção", () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3024, 4032)).toEqual({ width: 1200, height: 1600 });
  });
  it("não aumenta fotografias pequenas", () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });
});

describe("jpegSize", () => {
  it("lê a largura e a altura de um JPEG verdadeiro", () => {
    expect(jpegSize(fixture("foto-espaco.jpg"))).toEqual({
      width: 2400,
      height: 1600,
    });
    expect(jpegSize(fixture("foto-pessoa.jpg"))).toEqual({
      width: 900,
      height: 1200,
    });
  });
  it("recusa o que não é JPEG", () => {
    expect(jpegSize(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0]))).toBeNull();
    expect(jpegSize(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]))).toBeNull();
    expect(jpegSize(new Uint8Array(0))).toBeNull();
  });
});

describe("checkPhotoBytes", () => {
  it("aceita uma fotografia já reduzida", () => {
    expect(checkPhotoBytes(fixture("foto-pessoa.jpg"))).toEqual({
      ok: true,
      width: 900,
      height: 1200,
    });
  });
  it("recusa uma fotografia que não foi reduzida", () => {
    const r = checkPhotoBytes(fixture("foto-espaco.jpg"));
    expect(r.ok).toBe(false);
  });
  it("recusa ficheiros que não são fotografias", () => {
    const fake = new Uint8Array(5000).fill(0x41);
    expect(checkPhotoBytes(fake)).toEqual({
      ok: false,
      message: "O ficheiro não é uma fotografia.",
    });
  });
  it("recusa ficheiros grandes demais", () => {
    expect(checkPhotoBytes(new Uint8Array(1_600_000)).ok).toBe(false);
  });
});

describe("parseAlt", () => {
  it("limpa espaços", () => {
    expect(parseAlt("  Sala   de Pilates ")).toEqual({
      ok: true,
      alt: "Sala de Pilates",
    });
  });
  it("exige uma descrição", () => {
    expect(parseAlt("").ok).toBe(false);
    expect(parseAlt("x".repeat(161)).ok).toBe(false);
    expect(parseAlt(undefined).ok).toBe(false);
  });
});

describe("photoErrorMessage", () => {
  it("traduz os erros da base de dados", () => {
    expect(photoErrorMessage({ hint: "site_photos_max" })).toMatch(/12/);
    expect(photoErrorMessage({ code: "42501" })).toMatch(/permissão/);
    expect(photoErrorMessage({})).toBe(
      "Não foi possível guardar a fotografia.",
    );
  });
});

it("photoUrl", () => {
  expect(photoUrl("abc")).toBe("/fotos/abc");
});

it("byteaToBuffer", async () => {
  const { byteaToBuffer } = await import("./photos");
  expect([...byteaToBuffer("\\xffd8ff")]).toEqual([0xff, 0xd8, 0xff]);
  expect(byteaToBuffer(null).length).toBe(0);
});

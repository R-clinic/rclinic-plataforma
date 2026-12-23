import { describe, expect, it } from "vitest";
import {
  moveInList,
  parseGoogleReviews,
  parseFaq,
  parseHighlight,
  parsePromo,
  parseSiteInfo,
} from "./site";

const empty = {
  address: "",
  postalCode: "",
  city: "",
  phone: "",
  email: "",
  openingHours: "",
  mapsUrl: "",
  companyName: "",
  nif: "",
  ersNumber: "",
  pilatesInfo: "",
};

describe("parseSiteInfo", () => {
  it("vazio é válido (o site só mostra o que estiver preenchido)", () => {
    const r = parseSiteInfo(empty);
    expect(r.ok && r.row.city).toBe("Vagos");
  });
  it("normaliza telefone, código postal e NIF", () => {
    const r = parseSiteInfo({
      ...empty,
      phone: "234 000 000",
      postalCode: "3840385",
      nif: "123456789",
    });
    expect(r.ok && [r.row.phone_e164, r.row.postal_code, r.row.nif]).toEqual([
      "+351234000000",
      "3840-385",
      "123456789",
    ]);
  });
  it("recusa dados errados", () => {
    expect(parseSiteInfo({ ...empty, nif: "123456780" }).ok).toBe(false);
    expect(parseSiteInfo({ ...empty, mapsUrl: "http://x" }).ok).toBe(false);
    expect(parseSiteInfo({ ...empty, email: "x" }).ok).toBe(false);
  });
});

describe("parsePromo", () => {
  it("válida, com e sem fim", () => {
    expect(
      parsePromo({
        title: "Avaliação grátis",
        body: "",
        startsOn: "2026-12-01",
        endsOn: "",
        isActive: true,
      }),
    ).toEqual({
      ok: true,
      row: {
        title: "Avaliação grátis",
        body: null,
        starts_on: "2026-12-01",
        ends_on: null,
        is_active: true,
      },
    });
  });
  it("datas ao contrário", () => {
    expect(
      parsePromo({
        title: "Natal",
        body: "",
        startsOn: "2026-12-10",
        endsOn: "2026-12-01",
        isActive: true,
      }).ok,
    ).toBe(false);
  });
});

describe("parseGoogleReviews", () => {
  it("ligar exige o Place ID; o link do mapa não serve", () => {
    expect(parseGoogleReviews({ enabled: true, placeId: " " })).toEqual({
      ok: false,
      message: "Para ligar, falta o Place ID.",
    });
    expect(
      parseGoogleReviews({
        enabled: false,
        placeId: "https://maps.app.goo.gl/abc",
      }).ok,
    ).toBe(false);
    expect(
      parseGoogleReviews({ enabled: true, placeId: " ChIJ_exemplo_123 " }),
    ).toEqual({
      ok: true,
      row: {
        google_reviews_enabled: true,
        google_place_id: "ChIJ_exemplo_123",
      },
    });
    expect(parseGoogleReviews({ enabled: false, placeId: "" })).toEqual({
      ok: true,
      row: { google_reviews_enabled: false, google_place_id: null },
    });
  });
});

describe("O que nos distingue", () => {
  it("título e texto arrumados", () => {
    const r = parseHighlight({
      title: "  Avaliar   antes ",
      body: " Começa  por uma avaliação. ",
      isActive: true,
    });
    expect(r.ok && r.row).toEqual({
      title: "Avaliar antes",
      body: "Começa por uma avaliação.",
      is_active: true,
    });
  });
  it("vazio ou comprido demais é recusado", () => {
    expect(parseHighlight({ title: "", body: "ab", isActive: true }).ok).toBe(
      false,
    );
    expect(
      parseHighlight({ title: "Ok", body: "x".repeat(501), isActive: true }).ok,
    ).toBe(false);
  });
  it("subir e descer na lista", () => {
    expect(moveInList(["a", "b", "c"], "b", -1)).toEqual(["b", "a", "c"]);
    expect(moveInList(["a", "b", "c"], "c", 1)).toEqual(["a", "b", "c"]);
    expect(moveInList(["a", "b"], "x", 1)).toEqual(["a", "b"]);
  });
});

describe("parseFaq", () => {
  const base = {
    question: "  Como   marco uma consulta? ",
    answer: "Online, na área de cliente.",
    disciplineId: "",
    isActive: true,
  };
  it("limpa espaços e põe a página inicial sem especialidade", () => {
    expect(parseFaq(base)).toEqual({
      ok: true,
      row: {
        question: "Como marco uma consulta?",
        answer: "Online, na área de cliente.",
        discipline_id: null,
        is_active: true,
      },
    });
  });
  it("aceita uma especialidade", () => {
    const r = parseFaq({ ...base, disciplineId: "pilates" });
    expect(r.ok && r.row.discipline_id).toBe("pilates");
  });
  it("recusa perguntas e respostas fora dos limites", () => {
    expect(parseFaq({ ...base, question: "Oi?" }).ok).toBe(false);
    expect(parseFaq({ ...base, answer: "" }).ok).toBe(false);
    expect(parseFaq({ ...base, answer: "x".repeat(1501) }).ok).toBe(false);
    expect(parseFaq({ ...base, disciplineId: "Não!" }).ok).toBe(false);
  });
});

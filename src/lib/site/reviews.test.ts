import { describe, expect, it } from "vitest";
import {
  filledStars,
  formatRating,
  googleUrl,
  parsePlaceReviews,
  PLACE_ID_RE,
  placeDetailsUrl,
  reviewCountText,
  writeReviewUrl,
} from "./reviews";

const ID = "ChIJ_exemplo_1234567";

describe("avaliações do Google", () => {
  it("lê nota, número e avaliações (texto original, autor com link)", () => {
    const r = parsePlaceReviews(
      {
        rating: 4.83,
        userRatingCount: 127,
        googleMapsUri: "https://maps.google.com/?cid=123",
        reviews: [
          {
            rating: 5,
            text: { text: "Traduzido" },
            originalText: { text: "  Muito bom.  " },
            relativePublishTimeDescription: "há 2 semanas",
            authorAttribution: {
              displayName: "Ana Exemplo",
              uri: "https://www.google.com/maps/contrib/1",
            },
          },
          {
            rating: 2,
            text: { text: "Demorou." },
            authorAttribution: { displayName: "Rui", uri: "javascript:x" },
          },
        ],
      },
      ID,
    );
    expect(r.rating).toBe(4.8);
    expect(r.count).toBe(127);
    expect(r.allUrl).toBe("https://maps.google.com/?cid=123");
    expect(r.writeUrl).toBe(writeReviewUrl(ID));
    expect(r.reviews).toEqual([
      {
        author: "Ana Exemplo",
        authorUrl: "https://www.google.com/maps/contrib/1",
        rating: 5,
        text: "Muito bom.",
        when: "há 2 semanas",
      },
      // As menos positivas também aparecem (não se escolhem as melhores).
      {
        author: "Rui",
        authorUrl: null,
        rating: 2,
        text: "Demorou.",
        when: null,
      },
    ]);
  });

  it("sem nome do autor ou nota inválida não se mostra; no máximo 5", () => {
    const one = {
      rating: 5,
      text: { text: "x" },
      authorAttribution: { displayName: "A" },
    };
    const r = parsePlaceReviews(
      {
        reviews: [
          { rating: 5, text: { text: "sem autor" } },
          { ...one, rating: 9 },
          ...Array.from({ length: 6 }, () => one),
        ],
      },
      ID,
    );
    expect(r.reviews).toHaveLength(3);
    expect(r.rating).toBeNull();
    expect(r.count).toBe(0);
    expect(r.allUrl).toContain("place_id:ChIJ_exemplo_1234567");
  });

  it("resposta estranha não rebenta", () => {
    expect(parsePlaceReviews(null, ID).reviews).toEqual([]);
    expect(parsePlaceReviews({ reviews: "x" }, ID).reviews).toEqual([]);
  });

  it("texto muito longo é cortado", () => {
    const r = parsePlaceReviews(
      {
        reviews: [
          {
            rating: 4,
            text: { text: "a".repeat(3000) },
            authorAttribution: { displayName: "B" },
          },
        ],
      },
      ID,
    );
    expect(r.reviews[0].text).toHaveLength(1500);
  });

  it("só links https do Google", () => {
    expect(googleUrl("https://www.google.com/maps/contrib/1")).toBeTruthy();
    expect(googleUrl("http://www.google.com/x")).toBeNull();
    expect(googleUrl("https://google.com.evil.pt/x")).toBeNull();
    expect(googleUrl(42)).toBeNull();
  });

  it("Place ID, endereços e textos", () => {
    expect(PLACE_ID_RE.test(ID)).toBe(true);
    expect(PLACE_ID_RE.test("https://maps.google.com")).toBe(false);
    expect(placeDetailsUrl(ID)).toBe(
      "https://places.googleapis.com/v1/places/ChIJ_exemplo_1234567?languageCode=pt-PT&regionCode=PT",
    );
    expect(formatRating(4.8)).toBe("4,8");
    expect(formatRating(5)).toBe("5,0");
    expect(reviewCountText(1)).toBe("1 avaliação");
    expect(reviewCountText(127)).toBe("127 avaliações");
    expect(filledStars(4.6)).toBe(5);
    expect(filledStars(4.4)).toBe(4);
  });
});

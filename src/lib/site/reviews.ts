/**
 * Avaliações do Google no site (Places API, «Place Details (New)»).
 *
 * Regras do Google seguidas aqui (Places API — políticas e atribuições):
 *  - só o Place ID se guarda; as avaliações pedem-se quando a secção aparece e não se guardam;
 *  - o nome de quem escreveu fica junto de cada avaliação, com o link para o perfil;
 *  - sem mapa, a secção leva a atribuição «Google Maps» (texto tal e qual, sem tradução);
 *  - diz-se como estão ordenadas (pela ordem do Google) e não se escolhem as melhores.
 */

export const PLACE_ID_RE = /^[A-Za-z0-9_-]{10,200}$/;

export type GoogleReview = {
  author: string;
  /** Perfil de quem escreveu no Google Maps (só links https do Google). */
  authorUrl: string | null;
  rating: number;
  text: string | null;
  /** «há 2 semanas», como o Google escreve. */
  when: string | null;
};

export type GoogleReviews = {
  rating: number | null;
  count: number;
  reviews: GoogleReview[];
  /** Página da clínica no Google Maps (todas as avaliações). */
  allUrl: string;
  /** Abre a janela do Google para escrever uma avaliação. */
  writeUrl: string;
};

export const PLACES_FIELD_MASK = "rating,userRatingCount,reviews,googleMapsUri";
const MAX_TEXT = 1500;

export function placeDetailsUrl(placeId: string): string {
  return `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?languageCode=pt-PT&regionCode=PT`;
}

export function writeReviewUrl(placeId: string): string {
  return `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId)}`;
}

export function mapsPlaceUrl(placeId: string): string {
  return `https://www.google.com/maps/place/?q=place_id:${encodeURIComponent(placeId)}`;
}

/** Só links https de domínios do Google (o resto não se mostra). */
export function googleUrl(v: unknown): string | null {
  if (typeof v !== "string") return null;
  try {
    const u = new URL(v);
    const host = u.hostname.toLowerCase();
    const google =
      host === "google.com" ||
      host.endsWith(".google.com") ||
      host === "maps.app.goo.gl" ||
      host === "goo.gl";
    return u.protocol === "https:" && google ? u.toString() : null;
  } catch {
    return null;
  }
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/**
 * Lê a resposta do Google e fica só com o que o site mostra.
 * Texto original de quem escreveu (não a tradução automática).
 */
export function parsePlaceReviews(
  json: unknown,
  placeId: string,
): GoogleReviews {
  const o = (json && typeof json === "object" ? json : {}) as Record<
    string,
    unknown
  >;
  const rating =
    typeof o.rating === "number" && o.rating >= 1 && o.rating <= 5
      ? Math.round(o.rating * 10) / 10
      : null;
  const count =
    typeof o.userRatingCount === "number" && o.userRatingCount > 0
      ? Math.floor(o.userRatingCount)
      : 0;
  const list = Array.isArray(o.reviews) ? o.reviews : [];
  const reviews: GoogleReview[] = [];
  for (const r of list.slice(0, 5)) {
    if (!r || typeof r !== "object") continue;
    const x = r as Record<string, unknown>;
    const attr = (x.authorAttribution ?? {}) as Record<string, unknown>;
    const author = str(attr.displayName).slice(0, 80);
    const stars = typeof x.rating === "number" ? Math.round(x.rating) : 0;
    // Sem nome não se pode mostrar (o Google exige o autor junto da avaliação).
    if (!author || stars < 1 || stars > 5) continue;
    const textObj = (x.originalText ?? x.text ?? {}) as Record<string, unknown>;
    const text = str(textObj.text);
    reviews.push({
      author,
      authorUrl: googleUrl(attr.uri),
      rating: stars,
      text: text
        ? text.length > MAX_TEXT
          ? `${text.slice(0, MAX_TEXT - 1)}…`
          : text
        : null,
      when: str(x.relativePublishTimeDescription).slice(0, 40) || null,
    });
  }
  return {
    rating,
    count,
    reviews,
    allUrl: googleUrl(o.googleMapsUri) ?? mapsPlaceUrl(placeId),
    writeUrl: writeReviewUrl(placeId),
  };
}

export function formatRating(r: number): string {
  return r.toFixed(1).replace(".", ",");
}

export function reviewCountText(n: number): string {
  return n === 1 ? "1 avaliação" : `${n.toLocaleString("pt-PT")} avaliações`;
}

export function starsLabel(r: number): string {
  return `${formatRating(r)} de 5 estrelas`;
}

/** Estrelas cheias para uma nota (arredondada à unidade, como os cartões). */
export function filledStars(r: number): number {
  return Math.max(0, Math.min(5, Math.round(r)));
}

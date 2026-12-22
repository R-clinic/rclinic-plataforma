import { connection, NextResponse } from "next/server";
import { createPublicClient } from "@/lib/supabase/public";
import { clean, isSupabaseConfigured } from "@/lib/supabase/env";
import {
  parsePlaceReviews,
  PLACE_ID_RE,
  placeDetailsUrl,
  PLACES_FIELD_MASK,
} from "@/lib/site/reviews";

const NO_STORE = { "Cache-Control": "no-store" };
// Sempre 200: a secção só desaparece (sem erros no navegador dos visitantes).
const fail = (reason: string) =>
  NextResponse.json({ ok: false, reason }, { headers: NO_STORE });

/**
 * Avaliações do Google para a página inicial do site (pedidas quando a secção aparece).
 * Não se guardam nem ficam em cache (regras da Places API). A chave do Google só existe
 * no servidor (`GOOGLE_PLACES_API_KEY`); o navegador do visitante nunca fala com o Google.
 */
export async function GET() {
  await connection();
  if (!isSupabaseConfigured()) return fail("off");
  const { data: placeId, error } = await createPublicClient().rpc(
    "site_google_reviews",
  );
  if (error) return fail("db");
  if (typeof placeId !== "string" || !PLACE_ID_RE.test(placeId))
    return fail("off");
  const key = clean(process.env.GOOGLE_PLACES_API_KEY);
  if (!key) return fail("no_key");
  try {
    const res = await fetch(placeDetailsUrl(placeId), {
      headers: {
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask": PLACES_FIELD_MASK,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return fail("google");
    const reviews = parsePlaceReviews(await res.json(), placeId);
    return NextResponse.json({ ok: true, ...reviews }, { headers: NO_STORE });
  } catch {
    return fail("google");
  }
}

import { connection, NextResponse, type NextRequest } from "next/server";
import { isUuid } from "@/lib/agenda/booking";
import { byteaToBuffer } from "@/lib/site/photos";
import { createPublicClient } from "@/lib/supabase/public";
import { isSupabaseConfigured } from "@/lib/supabase/env";

/**
 * Fotografia do site (espaço ou equipa), só se estiver à vista. A imagem de cada
 * endereço nunca muda (outra fotografia = outro endereço), por isso fica em cache.
 */
export async function GET(_req: NextRequest, ctx: RouteContext<"/fotos/[id]">) {
  await connection();
  const { id } = await ctx.params;
  const notFound = () =>
    new NextResponse("Não encontrada", {
      status: 404,
      headers: { "Cache-Control": "public, max-age=300" },
    });
  if (!isUuid(id) || !isSupabaseConfigured()) return notFound();
  const { data, error } = await createPublicClient().rpc("site_photo_file", {
    p_id: id,
  });
  const photo = data?.[0];
  if (error || !photo || photo.mime !== "image/jpeg") return notFound();
  return new NextResponse(new Uint8Array(byteaToBuffer(photo.content)), {
    headers: {
      "Content-Type": "image/jpeg",
      // Um dia no navegador, um ano na rede da Vercel (esconder tira-a do site;
      // quem tiver o endereço antigo pode vê-la até a cache acabar).
      "Cache-Control": "public, max-age=86400, s-maxage=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

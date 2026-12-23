import { NextResponse, type NextRequest } from "next/server";
import { isUuid } from "@/lib/agenda/booking";
import { byteaToBuffer } from "@/lib/site/photos";
import { createClient } from "@/lib/supabase/server";

/** Fotografia do site para a equipa (também as escondidas), em Definições → Site. */
export async function GET(
  _req: NextRequest,
  ctx: RouteContext<"/definicoes/site/foto/[id]">,
) {
  const { id } = await ctx.params;
  if (!isUuid(id)) return new NextResponse("Não encontrada", { status: 404 });
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("site_photos")
    .select("content")
    .eq("id", id)
    .maybeSingle();
  if (error || !data) return new NextResponse("Sem acesso", { status: 403 });
  return new NextResponse(new Uint8Array(byteaToBuffer(data.content)), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/agenda/booking";

/**
 * Abrir um comprovativo (dados de saúde): só quem tem `hr.sensitive`.
 * A base de dados verifica a permissão e regista cada abertura.
 */
export async function GET(
  _req: NextRequest,
  ctx: RouteContext<"/rh/comprovativo/[id]">,
) {
  const { id } = await ctx.params;
  if (!isUuid(id)) return new NextResponse("Não encontrado", { status: 404 });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("leave_document_get", {
    p_id: id,
  });
  const doc = data?.[0];
  if (error || !doc) return new NextResponse("Sem acesso", { status: 403 });
  return new NextResponse(Buffer.from(doc.content_base64, "base64"), {
    headers: {
      "Content-Type": doc.mime,
      "Content-Disposition": `inline; filename="${encodeURIComponent(doc.filename)}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

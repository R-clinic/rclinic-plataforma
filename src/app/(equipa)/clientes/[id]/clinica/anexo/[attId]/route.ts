import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/agenda/booking";

/**
 * Abrir um anexo da ficha clínica (dados de saúde). A base de dados verifica se a
 * pessoa pode ver e regista cada abertura.
 */
export async function GET(
  _req: NextRequest,
  ctx: RouteContext<"/clientes/[id]/clinica/anexo/[attId]">,
) {
  const { attId } = await ctx.params;
  if (!isUuid(attId))
    return new NextResponse("Não encontrado", { status: 404 });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("clinical_attachment_get", {
    p_id: attId,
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

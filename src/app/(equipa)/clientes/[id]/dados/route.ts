import { NextResponse, type NextRequest } from "next/server";
import { isUuid } from "@/lib/agenda/booking";
import { getMyPermissions } from "@/lib/auth/permissions";
import { getStaffSession } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import { dateKeyOf } from "@/lib/time/lisbon";

/**
 * Exportar os dados de um cliente (pedido de acesso/portabilidade): ficheiro JSON com a ficha e o que está
 * ligado a ela. Só `clients.export`; a BD regista cada exportação. Sem ficha clínica nem notas internas.
 */
export async function GET(
  _req: NextRequest,
  ctx: RouteContext<"/clientes/[id]/dados">,
) {
  const { id } = await ctx.params;
  if (!isUuid(id)) return new NextResponse("Não encontrado", { status: 404 });
  const session = await getStaffSession();
  if (session.state !== "ok")
    return new NextResponse("Sem sessão", { status: 401 });
  const perms = await getMyPermissions();
  if (!perms.has("clients.export"))
    return new NextResponse("Sem acesso", { status: 403 });

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("client_data_export", {
    p_client: id,
  });
  if (error)
    return new NextResponse(
      error.code === "P0002" ? "Não encontrado" : "Sem acesso",
      { status: error.code === "P0002" ? 404 : 403 },
    );
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="Rclinic-dados-cliente-${dateKeyOf(new Date())}.json"`,
      "cache-control": "no-store",
    },
  });
}

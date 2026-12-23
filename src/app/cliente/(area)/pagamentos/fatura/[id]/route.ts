import { NextResponse, type NextRequest } from "next/server";
import { isUuid } from "@/lib/agenda/booking";
import { moloniPdfLink } from "@/lib/billing/invoicing";
import { getPortalSession } from "@/lib/portal/session";
import { createClient } from "@/lib/supabase/server";

/**
 * Área de cliente: abre o PDF de uma fatura-recibo do próprio cliente (emitida no Moloni).
 * A base de dados confirma que a fatura é dele; o link do Moloni é temporário, pede-se na hora.
 */
export async function GET(
  request: NextRequest,
  ctx: RouteContext<"/cliente/pagamentos/fatura/[id]">,
) {
  const { id } = await ctx.params;
  const back = new URL("/cliente/pagamentos?fatura=indisponivel", request.url);
  const session = await getPortalSession();
  if (session.state !== "ok" || !isUuid(id)) return NextResponse.redirect(back);
  const supabase = await createClient();
  const { data } = await supabase.rpc("portal_invoice_pdf", { p_invoice: id });
  const doc = data?.[0];
  if (!doc) return NextResponse.redirect(back);
  const url = await moloniPdfLink(doc.company_id, Number(doc.document_id));
  if (!url) return NextResponse.redirect(back);
  return NextResponse.redirect(url);
}

import { NextResponse, type NextRequest } from "next/server";
import { isUuid } from "@/lib/agenda/booking";
import { moloniPdfLink } from "@/lib/billing/invoicing";
import { createClient } from "@/lib/supabase/server";

/**
 * Abre o PDF de uma fatura emitida pela app no Moloni. Só quem vê a Caixa (o RLS da
 * tabela das faturas decide); o link do Moloni é temporário, por isso pede-se na hora.
 */
export async function GET(
  request: NextRequest,
  ctx: RouteContext<"/caixa/fatura/[id]">,
) {
  const { id } = await ctx.params;
  const back = new URL("/caixa", request.url);
  if (!isUuid(id)) return NextResponse.redirect(back);
  const supabase = await createClient();
  const [{ data: inv }, { data: settings }] = await Promise.all([
    supabase
      .from("payment_invoices")
      .select("provider_document_id, source")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("invoicing_settings").select("company_id").maybeSingle(),
  ]);
  if (
    inv?.source !== "moloni" ||
    !inv.provider_document_id ||
    !settings?.company_id
  )
    return NextResponse.redirect(back);
  const url = await moloniPdfLink(
    settings.company_id,
    inv.provider_document_id,
  );
  if (!url) return NextResponse.redirect(back);
  return NextResponse.redirect(url);
}

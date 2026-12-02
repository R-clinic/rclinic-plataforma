import { NextResponse } from "next/server";
import { createPublicClient } from "@/lib/supabase/public";

/**
 * "Deixar de receber" num clique (cabeçalho List-Unsubscribe-Post dos emails):
 * os programas de email (Gmail, Outlook…) fazem um POST para aqui.
 */
export async function POST(
  _request: Request,
  ctx: RouteContext<"/api/sair/[code]">,
) {
  const { code } = await ctx.params;
  if (!/^[0-9a-f]{16}$/.test(code))
    return NextResponse.json({ ok: false }, { status: 400 });
  const { data, error } = await createPublicClient().rpc(
    "messages_unsubscribe",
    { p_code: code },
  );
  return NextResponse.json(
    { ok: Boolean(data) && !error },
    {
      status: data && !error ? 200 : 404,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

import { connection, NextResponse } from "next/server";
import { cronAuthorized } from "@/lib/cron";
import { processInvoiceJobs } from "@/lib/billing/invoicing";

/**
 * Emite no Moloni as faturas que a base de dados tem na fila (as que falharam e voltam a
 * tentar). Chamada de 5 em 5 minutos pela tarefa automática da BD (pg_cron + pg_net), com a
 * chave que a BD envia (`cronAuthorized`). Só emite o que já estava pedido, e só devolve números.
 */
async function run(request: Request) {
  await connection();
  if (!(await cronAuthorized(request)))
    return NextResponse.json({ ok: false }, { status: 401 });
  try {
    const r = await processInvoiceJobs({ limit: 20 });
    if (!r)
      return NextResponse.json(
        { ok: false, motivo: "sem chave do servidor" },
        { status: 503 },
      );
    return NextResponse.json(
      { ok: true, issued: r.issued, test: r.test, failed: r.failed },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

export const GET = run;
export const POST = run;

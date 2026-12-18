import { connection, NextResponse } from "next/server";
import { cronAuthorized } from "@/lib/cron";
import { dispatchMessages } from "@/lib/messages/dispatch";

/**
 * Envia as mensagens que a base de dados pôs na fila. Chamada de 5 em 5 minutos pela
 * tarefa automática da BD (pg_cron + pg_net), com a chave que a BD envia (`cronAuthorized`).
 * Só envia o que já estava para sair, e só devolve números (nunca nomes, contactos ou textos).
 */
async function run(request: Request) {
  await connection();
  if (!(await cronAuthorized(request)))
    return NextResponse.json({ ok: false }, { status: 401 });
  try {
    const r = await dispatchMessages(100);
    if (!r)
      return NextResponse.json(
        { ok: false, motivo: "sem chave do servidor" },
        { status: 503 },
      );
    return NextResponse.json(
      { ok: true, ...r },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

export const GET = run;
export const POST = run;

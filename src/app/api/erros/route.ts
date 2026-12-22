import { NextResponse, type NextRequest } from "next/server";
import {
  buildReport,
  ignoreBrowserError,
  routeFromPath,
} from "@/lib/launch/errors";
import { logError } from "@/lib/launch/log";

/**
 * Erros do navegador (equipa, área de cliente e site), enviados pelo `ErrorReporter`.
 * Só do próprio site (cabeçalho Origin), pequenos, e limpos antes de guardar. A base de
 * dados junta os repetidos e põe um limite por dia.
 */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req.headers.get("origin"), req.headers.get("host")))
    return new NextResponse(null, { status: 403 });
  const raw = await req.text();
  if (raw.length > 4000) return new NextResponse(null, { status: 413 });
  let body: { path?: unknown; name?: unknown; message?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const message = typeof body.message === "string" ? body.message : null;
  if (!ignoreBrowserError(message)) {
    await logError(
      buildReport({
        source: "browser",
        route: routeFromPath(typeof body.path === "string" ? body.path : null),
        name: typeof body.name === "string" ? body.name : null,
        message,
      }),
    );
  }
  return new NextResponse(null, { status: 204 });
}

function sameOrigin(origin: string | null, host: string | null): boolean {
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

import { NextResponse, type NextRequest } from "next/server";
import { hostsFrom } from "@/lib/site/hosts";
import {
  cleanVisitPath,
  isBot,
  isVisitKind,
  visitDevice,
  visitSource,
} from "@/lib/site/visits";
import { createPublicClient } from "@/lib/supabase/public";
import { isSupabaseConfigured } from "@/lib/supabase/env";

/**
 * Visitas ao site (Relatórios → Site), enviadas pelo `SiteBeacon`. Só do próprio site,
 * pequenas, sem robôs. Guarda-se só a contagem: nunca o IP, o navegador nem a hora.
 */
export async function POST(req: NextRequest) {
  const host = req.headers.get("host")?.toLowerCase() ?? "";
  if (!sameOrigin(req.headers.get("origin"), host))
    return new NextResponse(null, { status: 403 });
  const ua = req.headers.get("user-agent");
  const raw = await req.text();
  if (raw.length > 1000) return new NextResponse(null, { status: 413 });
  if (isBot(ua) || !isSupabaseConfigured())
    return new NextResponse(null, { status: 204 });
  let body: { path?: unknown; kind?: unknown; ref?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const path = cleanVisitPath(body.path);
  if (!path || !isVisitKind(body.kind))
    return new NextResponse(null, { status: 204 });
  const own = [
    host.split(":")[0],
    ...(hostsFrom(process.env.NEXT_PUBLIC_SITE_URL?.trim())?.site ?? []),
  ];
  await createPublicClient().rpc("site_visit_add", {
    p_path: path,
    p_kind: body.kind,
    p_source: visitSource(body.ref, own),
    p_device: visitDevice(ua),
  });
  return new NextResponse(null, { status: 204 });
}

function sameOrigin(origin: string | null, host: string): boolean {
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

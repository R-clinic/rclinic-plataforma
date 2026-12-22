import { createPublicClient } from "@/lib/supabase/public";
import { buildIcs, CALENDAR_TOKEN } from "@/lib/agenda/ical";

/**
 * Agenda pessoal no calendário do telemóvel: /api/calendario/<código>.ics.
 * Sem sessão (os calendários não entram): o código aleatório é a chave. Só «Ocupado».
 */
export async function GET(
  request: Request,
  ctx: RouteContext<"/api/calendario/[file]">,
) {
  const { file } = await ctx.params;
  const token = file.replace(/\.ics$/, "");
  const notFound = () =>
    new Response("Não encontrado.", {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  if (!CALENDAR_TOKEN.test(token)) return notFound();
  const db = createPublicClient();
  const { data, error } = await db.rpc("calendar_feed", { p_token: token });
  // Código errado, link trocado/desligado ou pessoa inativa: a função recusa.
  if (error) return notFound();
  const host = new URL(request.url).host;
  return new Response(buildIcs(data ?? [], new Date(), host), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="rclinic.ics"',
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}

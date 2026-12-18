import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * As rotas chamadas pelas tarefas automáticas da BD (pg_cron + pg_net) só correm com a
 * chave que a própria BD envia no cabeçalho `x-cron-secret` (gerada na BD, nunca no
 * código). Devolve true se a chave for válida.
 */
export async function cronAuthorized(request: Request): Promise<boolean> {
  const secret = request.headers.get("x-cron-secret");
  if (!secret) return false;
  const db = createAdminClient();
  if (!db) return false;
  const { data, error } = await db.rpc("cron_secret_valid", {
    p_secret: secret,
  });
  return !error && data === true;
}

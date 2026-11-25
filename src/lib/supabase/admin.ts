import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { clean, supabaseUrl } from "./env";

/**
 * Cliente com a CHAVE SECRETA (ignora o RLS). Só em código de servidor e só
 * para tarefas que a pessoa não pode fazer com a sua própria sessão
 * (ex.: contar tentativas de entrada antes de ela ter sessão).
 * Devolve null se a chave não estiver configurada.
 */
export function createAdminClient() {
  const key = clean(process.env.SUPABASE_SECRET_KEY);
  if (!key) return null;
  return createClient<Database>(supabaseUrl(), key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

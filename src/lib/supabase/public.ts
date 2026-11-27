import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { supabasePublishableKey, supabaseUrl } from "./env";

/**
 * Cliente "visitante" (sem sessão nem cookies) para dados públicos do site
 * (funções `site_*`). Pode ser usado dentro de "use cache": não lê o pedido.
 */
export function createPublicClient() {
  return createSupabaseClient<Database>(
    supabaseUrl(),
    supabasePublishableKey(),
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    },
  );
}

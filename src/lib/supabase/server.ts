import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { createServerClient } from "@supabase/ssr";
import type { Database } from "./database.types";
import { supabasePublishableKey, supabaseUrl } from "./env";

/**
 * Cliente Supabase para Server Components, Server Actions e Route Handlers.
 * Usa a chave publicável + a sessão do utilizador: o RLS aplica-se sempre.
 */
export async function createClient() {
  // Pedido pessoal: nunca pré-gerado (a biblioteca lê a hora e os cookies).
  await connection();
  const cookieStore = await cookies();
  return createServerClient<Database>(supabaseUrl(), supabasePublishableKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Chamado a partir de um Server Component (não pode escrever cookies).
          // O proxy (src/proxy.ts) renova a sessão no pedido seguinte.
        }
      },
    },
  });
}

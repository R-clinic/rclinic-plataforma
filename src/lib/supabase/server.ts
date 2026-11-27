import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { createServerClient } from "@supabase/ssr";
import type { Database } from "./database.types";
import { supabasePublishableKey, supabaseUrl } from "./env";
import {
  cookieOptionsFor,
  KIND_COOKIE,
  parseKind,
  type SessionKind,
} from "@/lib/auth/session-policy";

/**
 * Cliente Supabase para Server Components, Server Actions e Route Handlers.
 * Usa a chave publicável + a sessão do utilizador: o RLS aplica-se sempre.
 */
export async function createClient(opts?: { kind?: SessionKind }) {
  // Pedido pessoal: nunca pré-gerado (a biblioteca lê a hora e os cookies).
  await connection();
  const cookieStore = await cookies();
  // Equipa: cookies de sessão (acabam ao fechar o navegador). Ver session-policy.ts.
  const kind = opts?.kind ?? parseKind(cookieStore.get(KIND_COOKIE)?.value);
  return createServerClient<Database>(supabaseUrl(), supabasePublishableKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, cookieOptionsFor(kind, options));
          }
        } catch {
          // Chamado a partir de um Server Component (não pode escrever cookies).
          // O proxy (src/proxy.ts) renova a sessão no pedido seguinte.
        }
      },
    },
  });
}

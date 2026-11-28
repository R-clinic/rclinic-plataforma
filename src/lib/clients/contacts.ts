import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { contactSearchArgs } from "./search";

type Sb = Awaited<ReturnType<typeof createClient>>;

export type ClientContacts = {
  phone: string | null;
  phoneAlt: string | null;
  email: string | null;
};

/**
 * Telefone e email dos clientes pedidos. A BD só os devolve a quem tem
 * `clients.contacts`; para os outros o mapa vem vazio.
 */
export async function loadContacts(
  supabase: Sb,
  ids: string[],
): Promise<Map<string, ClientContacts>> {
  const unique = [...new Set(ids.filter(Boolean))];
  const out = new Map<string, ClientContacts>();
  if (!unique.length) return out;
  const { data, error } = await supabase.rpc("client_contacts", {
    p_ids: unique,
  });
  if (error) throw new Error(`Erro ao ler contactos: ${error.code ?? ""}`);
  for (const c of data ?? [])
    out.set(c.id, {
      phone: c.phone_e164,
      phoneAlt: c.phone_alt_e164,
      email: c.email,
    });
  return out;
}

/** Ids dos clientes cujo telefone/email coincide com a pesquisa. */
export async function idsByContact(supabase: Sb, query: string) {
  const args = contactSearchArgs(query);
  if (!args) return [];
  const { data } = await supabase.rpc("client_ids_by_contact", args);
  return (data ?? []) as string[];
}

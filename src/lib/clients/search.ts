import { normalizePhone } from "@/lib/phone";
import { normalizeNif } from "@/lib/nif";

/**
 * O que procurar nos contactos (telefone/email). Os contactos só se leem pela
 * função `client_ids_by_contact` (a BD só responde a quem tem `clients.contacts`).
 */
export function contactSearchArgs(
  query: string,
): { p_phone?: string; p_email?: string } | null {
  const q = query.trim().slice(0, 60);
  if (q.length < 2) return null;
  const phone = normalizePhone(q);
  const email = q.includes("@") || /[a-z]/i.test(q) ? q.toLowerCase() : null;
  if (!phone && !email) return null;
  return { p_phone: phone ?? undefined, p_email: email ?? undefined };
}

/**
 * Filtro PostgREST (`.or(...)`) para procurar clientes por nome, NIF ou n.º do
 * Zappy, mais os ids encontrados pelos contactos. Null se a pesquisa for curta demais.
 */
export function clientSearchFilter(
  query: string,
  contactIds: string[] = [],
): string | null {
  const q = query.trim().slice(0, 60);
  if (q.length < 2) return null;
  // Tirar caracteres com significado especial nos filtros do PostgREST.
  const safe = q.replace(/[%_,()"\\:*]/g, " ").trim();
  if (!safe) return null;
  const parts = [`full_name.ilike.%${safe}%`];
  const nif = normalizeNif(q);
  if (/^\d{9}$/.test(nif)) parts.push(`nif.eq.${nif}`);
  if (/^[\w-]{1,40}$/.test(safe)) parts.push(`legacy_ref.eq.${safe}`);
  const ids = contactIds.filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  if (ids.length) parts.push(`id.in.(${ids.join(",")})`);
  return parts.join(",");
}

import { normalizePhone } from "@/lib/phone";
import { normalizeNif } from "@/lib/nif";

/**
 * Filtro PostgREST (`.or(...)`) para procurar clientes por nome, telemóvel,
 * email, NIF ou n.º do Zappy. Devolve null se a pesquisa for curta demais.
 */
export function clientSearchFilter(query: string): string | null {
  const q = query.trim().slice(0, 60);
  if (q.length < 2) return null;
  // Tirar caracteres com significado especial nos filtros do PostgREST.
  const safe = q.replace(/[%_,()"\\:*]/g, " ").trim();
  if (!safe) return null;
  const like = `%${safe}%`;
  const parts = [`full_name.ilike.${like}`];

  const phone = normalizePhone(q);
  if (phone) parts.push(`phone_e164.eq.${phone}`, `phone_alt_e164.eq.${phone}`);
  if (safe.includes("@") || /[a-z]/i.test(safe))
    parts.push(`email.ilike.${like}`);
  const nif = normalizeNif(q);
  if (/^\d{9}$/.test(nif)) parts.push(`nif.eq.${nif}`);
  if (/^[\w-]{1,40}$/.test(safe)) parts.push(`legacy_ref.eq.${safe}`);
  return parts.join(",");
}

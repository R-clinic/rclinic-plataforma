/**
 * Erros da plataforma: limpar o que se guarda. Nunca se guardam dados de clientes nem de
 * saúde: o sítio é o nome do ficheiro da página (`/clientes/[id]`), nunca o endereço com
 * ids ou pesquisas, e a mensagem perde números, emails, endereços e tudo o que vier entre
 * aspas ou parênteses (é aí que o Postgres e o JavaScript põem os valores).
 */

export type ErrorSource = "server" | "browser";

export type ErrorReport = {
  source: ErrorSource;
  route: string;
  name: string | null;
  message: string | null;
  digest: string | null;
  fingerprint: string;
};

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** Mensagem sem valores: só as palavras do erro, até 300 caracteres. */
export function scrubMessage(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const text = raw
    .replace(/\s+/g, " ")
    .replace(/"[^"]*"|'[^']*'|«[^»]*»|`[^`]*`/g, "…")
    .replace(/\([^()]*\)/g, "(…)")
    .replace(/\[[^\][]*\]/g, "[…]")
    .replace(/https?:\/\/\S+/gi, "<endereço>")
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "<email>")
    .replace(UUID, "<id>")
    .replace(/\+?\d[\d\s.,:/-]*\d|\d/g, "#")
    .replace(/\b[A-Za-z0-9_-]{24,}\b/g, "<código>")
    .trim();
  return text ? text.slice(0, 300) : null;
}

/**
 * Sítio do erro a partir de um endereço (navegador): sem pesquisa nem #, e cada parte
 * que pareça um id (números, códigos compridos, uuid) passa a `[id]`.
 */
export function routeFromPath(path: string | null | undefined): string {
  if (!path) return "?";
  const bare = path.split(/[?#]/)[0] || "/";
  const parts = bare
    .split("/")
    .filter(Boolean)
    .map((p) => (/\d/.test(p) || p.length > 24 ? "[id]" : p));
  return `/${parts.join("/")}`.slice(0, 200);
}

/** Nome do erro (TypeError…) só se tiver a forma de um nome. */
export function cleanName(raw: string | null | undefined): string | null {
  const v = raw?.trim();
  return v && /^[A-Za-z][A-Za-z0-9_]{0,79}$/.test(v) ? v : null;
}

/** Código do Next que liga o erro aos registos da Vercel (só algarismos e letras). */
export function cleanDigest(raw: unknown): string | null {
  const v = typeof raw === "string" ? raw.trim() : "";
  return /^[A-Za-z0-9_-]{1,40}$/.test(v) ? v : null;
}

/** Impressão digital curta (FNV-1a, 32 bits): o mesmo erro no mesmo sítio = a mesma linha. */
export function fingerprintOf(parts: (string | null)[]): string {
  let h = 0x811c9dc5;
  for (const ch of parts.map((p) => p ?? "").join("|")) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

export function buildReport(input: {
  source: ErrorSource;
  route: string;
  name?: string | null;
  message?: string | null;
  digest?: unknown;
}): ErrorReport {
  const name = cleanName(input.name);
  const message = scrubMessage(input.message);
  const route = input.route.slice(0, 200) || "?";
  return {
    source: input.source,
    route,
    name,
    message,
    digest: cleanDigest(input.digest),
    fingerprint: fingerprintOf([input.source, route, name, message]),
  };
}

/** Erros do navegador que não vêm da plataforma (extensões, rede) e não interessam. */
export function ignoreBrowserError(
  message: string | null | undefined,
): boolean {
  const m = message ?? "";
  return (
    !m ||
    /^Script error\.?$/i.test(m) ||
    /ResizeObserver loop/i.test(m) ||
    /chrome-extension:|moz-extension:|safari-extension:/i.test(m)
  );
}

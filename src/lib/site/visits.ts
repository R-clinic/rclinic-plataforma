/**
 * Visitas ao site sem cookies (Relatórios → Site): só contagens por dia, página, tipo,
 * origem e aparelho. Nada que identifique quem visita (sem IP, cookies nem identificadores).
 */

export type VisitKind = "view" | "book" | "call";
export type VisitSource =
  "google" | "search" | "social" | "direct" | "other" | "internal";
export type VisitDevice = "mobile" | "desktop";

const PATH = /^\/([a-z0-9]+(-[a-z0-9]+)*(\/[a-z0-9]+(-[a-z0-9]+)*)?)?$/;

/** Endereço limpo (sem parâmetros nem barra final) ou null se não for uma página do site. */
export function cleanVisitPath(path: unknown): string | null {
  if (typeof path !== "string") return null;
  let p = path.split(/[?#]/)[0].toLowerCase();
  if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
  return p.length <= 90 && PATH.test(p) ? p : null;
}

export function isVisitKind(k: unknown): k is VisitKind {
  return k === "view" || k === "book" || k === "call";
}

const SEARCH =
  /(^|\.)(bing\.com|duckduckgo\.com|yahoo\.com|ecosia\.org|sapo\.pt|yandex\.[a-z]+|search\.brave\.com)$/;
const SOCIAL =
  /(^|\.)(facebook\.com|fb\.com|instagram\.com|t\.co|twitter\.com|x\.com|linkedin\.com|lnkd\.in|whatsapp\.com|wa\.me|tiktok\.com|youtube\.com|pinterest\.[a-z]+|threads\.net)$/;

/** De onde veio a visita, pelo endereço anterior (`document.referrer`). */
export function visitSource(
  referrer: unknown,
  ownHosts: string[],
): VisitSource {
  if (typeof referrer !== "string" || !referrer) return "direct";
  if (referrer === "internal") return "internal";
  let host: string;
  try {
    host = new URL(referrer).hostname.toLowerCase();
  } catch {
    return "other";
  }
  if (ownHosts.some((h) => h && (host === h || host.endsWith(`.${h}`))))
    return "internal";
  if (/(^|\.)google\.[a-z.]+$/.test(host)) return "google";
  if (SEARCH.test(host)) return "search";
  if (SOCIAL.test(host)) return "social";
  return "other";
}

/** Telemóvel/tablet ou computador, pelo navegador. */
export function visitDevice(ua: string | null): VisitDevice {
  return ua && /Mobi|Android|iPhone|iPad|iPod/i.test(ua) ? "mobile" : "desktop";
}

/** Robôs (Google, pré-visualizações de links…) não contam. */
export function isBot(ua: string | null): boolean {
  if (!ua) return true;
  return /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|headless|lighthouse|monitor|curl|wget|python|axios|node-fetch/i.test(
    ua,
  );
}

export const SOURCE_LABEL: Record<Exclude<VisitSource, "internal">, string> = {
  google: "Google",
  search: "Outros motores de pesquisa",
  social: "Redes sociais e WhatsApp",
  direct: "Direto (endereço escrito ou favorito)",
  other: "Outros sites",
};

/** Nome da página para o relatório. */
export function visitPathLabel(path: string): string {
  if (path === "/") return "Início";
  if (path === "/pilates") return "Pilates";
  if (path === "/contactos") return "Contactos";
  if (path === "/conselhos") return "Conselhos e novidades";
  if (path === "/privacidade") return "Privacidade";
  const [, first, second] = path.split("/");
  const words = (s: string) =>
    s.charAt(0).toUpperCase() + s.slice(1).replace(/-/g, " ");
  if (first === "especialidades" && second) return words(second);
  if (first === "conselhos" && second) return `Artigo: ${words(second)}`;
  return path;
}

/** Percentagem inteira (0 se não houver total). */
export function share(n: number, total: number): number {
  return total > 0 ? Math.round((n / total) * 100) : 0;
}

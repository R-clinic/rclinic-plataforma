/**
 * Dois endereços, um só projeto:
 *  - rclinicvagos.pt (e www.) → o SITE da clínica;
 *  - agenda.rclinicvagos.pt   → a PLATAFORMA (agenda, área de cliente, equipa).
 * Outros endereços (pré-visualizações da Vercel, localhost) mostram tudo.
 */

/** Páginas do site público. */
export const SITE_PATHS = [
  "/",
  "/pilates",
  "/contactos",
  "/conselhos",
] as const;

/** Páginas que servem nos dois endereços. */
const SHARED_PATHS = [
  "/privacidade",
  "/api/saude",
  "/api/erros",
  "/api/visita",
  "/api/avaliacoes",
  "/robots.txt",
  "/sitemap.xml",
];

/** Páginas das especialidades (/especialidades/fisioterapia…). */
export const SPECIALTY_PREFIX = "/especialidades/";

/** Artigos «Conselhos e novidades» (/conselhos/<endereço>). */
export const ARTICLE_PREFIX = "/conselhos/";

export function isSitePath(path: string): boolean {
  if ((SITE_PATHS as readonly string[]).includes(path)) return true;
  // Uma página por especialidade (/especialidades/<endereço>) e por artigo
  // (/conselhos/<endereço>), um só nível.
  for (const prefix of [SPECIALTY_PREFIX, ARTICLE_PREFIX])
    if (
      path.startsWith(prefix) &&
      /^[a-z0-9]+(-[a-z0-9]+)*$/.test(path.slice(prefix.length))
    )
      return true;
  return false;
}

/** Endereço da plataforma (de NEXT_PUBLIC_SITE_URL) e do site (o mesmo sem "agenda."). */
export function hostsFrom(
  appUrl: string | undefined,
): { app: string; site: string[] } | null {
  if (!appUrl) return null;
  let app: string;
  try {
    app = new URL(appUrl).host.toLowerCase();
  } catch {
    return null;
  }
  if (!app.startsWith("agenda.")) return null;
  const apex = app.slice("agenda.".length);
  return { app, site: [apex, `www.${apex}`] };
}

/**
 * Para onde mandar um pedido: null = segue normalmente; senão, o endereço completo
 * para onde redirecionar (mantendo o caminho e a pesquisa).
 */
export function routeByHost(
  host: string | null,
  path: string,
  search: string,
  appUrl: string | undefined,
): string | null {
  const hosts = hostsFrom(appUrl);
  if (!hosts || !host) return null;
  const h = host.toLowerCase().split(":")[0];
  if (SHARED_PATHS.includes(path)) return null;

  if (hosts.site.includes(h)) {
    // No endereço do site, tudo o que não é página do site vai para a plataforma.
    if (isSitePath(path)) return null;
    return `https://${hosts.app}${path}${search}`;
  }
  if (h === hosts.app) {
    // Na plataforma, a página inicial é a área de cliente; as do site vão para o site.
    if (path === "/") return `https://${hosts.app}/cliente`;
    if (isSitePath(path)) return `https://${hosts.site[0]}${path}${search}`;
  }
  return null;
}

/** Endereço público do site (https://rclinicvagos.pt), ou o da app se não houver "agenda.". */
export function publicSiteUrl(appUrl: string | undefined): string {
  const hosts = hostsFrom(appUrl);
  if (hosts) return `https://${hosts.site[0]}`;
  return (appUrl ?? "http://localhost:3000").replace(/\/$/, "");
}

/**
 * Página inicial do site, para o logótipo da área da equipa: com domínio próprio é
 * https://rclinicvagos.pt/ (na agenda, "/" iria para a área de cliente); sem ele
 * (local, pré-visualizações) site e agenda estão no mesmo endereço e basta "/".
 */
export function siteHomeHref(appUrl: string | undefined): string {
  const hosts = hostsFrom(appUrl?.trim());
  return hosts ? `https://${hosts.site[0]}/` : "/";
}

/** Páginas que os motores de busca podem ver (o resto é a plataforma: não se indexa). */
export const INDEXABLE_PATHS = [...SITE_PATHS, "/privacidade"] as const;

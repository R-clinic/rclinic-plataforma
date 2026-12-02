/** Caminhos da área da equipa e regras de redirecionamento seguras. */

export const LOGIN_PATH = "/entrar";
export const STAFF_HOME = "/agenda";

/** Páginas que exigem sessão da equipa. */
const PROTECTED_PREFIXES = [
  "/agenda",
  "/aulas",
  "/caixa",
  "/clientes",
  "/conta",
  "/definicoes",
  "/equipa",
  "/ponto",
  "/rh",
];

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

/**
 * Para onde ir depois de entrar. Só aceita caminhos internos (começam por "/"
 * e não por "//"), para ninguém usar o link de entrada para mandar a pessoa
 * para outro site.
 */
export function safeNext(
  next: string | null | undefined,
  fallback = STAFF_HOME,
): string {
  if (
    !next ||
    !next.startsWith("/") ||
    next.startsWith("//") ||
    next.includes("\\")
  ) {
    return fallback;
  }
  try {
    const base = "http://rclinic.invalid";
    const url = new URL(next, base);
    if (url.origin !== base) return fallback;
    if (
      url.pathname === LOGIN_PATH ||
      url.pathname.startsWith(`${LOGIN_PATH}/`)
    )
      return fallback;
    return url.pathname + url.search;
  } catch {
    return fallback;
  }
}

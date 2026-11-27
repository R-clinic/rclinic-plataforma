/**
 * Quanto tempo uma sessão fica aberta sem uso (decisão do Rodrigo, 2026-11-27):
 *  - equipa: 1 hora sem uso, e termina ao fechar o navegador (cookies de sessão);
 *  - clientes: 30 dias sem uso.
 * O proxy guarda a hora do último pedido no cookie `rc_seen` e o tipo de conta em `rc_kind`.
 */

export type SessionKind = "staff" | "client";

export const KIND_COOKIE = "rc_kind";
export const SEEN_COOKIE = "rc_seen";

export const IDLE_LIMIT_MS: Record<SessionKind, number> = {
  staff: 60 * 60 * 1000,
  client: 30 * 24 * 60 * 60 * 1000,
};

/** Só se reescreve o cookie de "última vez" se passou mais de 1 minuto (menos escritas). */
const TOUCH_EVERY_MS = 60 * 1000;

export function parseKind(v: string | undefined | null): SessionKind | null {
  return v === "staff" || v === "client" ? v : null;
}

export type SessionDecision = "ok" | "touch" | "expired";

export function sessionDecision(opts: {
  kind: SessionKind;
  seen: string | undefined | null;
  now: number;
}): SessionDecision {
  const seen = Number(opts.seen);
  // Sem registo (sessão anterior a esta regra): começa a contar agora.
  if (!opts.seen || !Number.isFinite(seen) || seen <= 0) return "touch";
  // Relógio para trás (ou cookie mexido): recomeça.
  if (seen > opts.now + TOUCH_EVERY_MS) return "touch";
  if (opts.now - seen > IDLE_LIMIT_MS[opts.kind]) return "expired";
  return opts.now - seen > TOUCH_EVERY_MS ? "touch" : "ok";
}

type CookieOpts = {
  maxAge?: number;
  expires?: Date;
  [k: string]: unknown;
};

/**
 * Opções dos cookies de sessão: para a equipa sem prazo (apagam-se ao fechar o
 * navegador); para clientes ficam como o Supabase as define.
 */
export function cookieOptionsFor<T extends CookieOpts>(
  kind: SessionKind | null,
  options: T,
): T {
  if (kind !== "staff") return options;
  // Um cookie a apagar (maxAge 0) continua a ser apagado.
  if (options.maxAge === 0) return options;
  const rest = { ...options };
  delete rest.maxAge;
  delete rest.expires;
  return rest;
}

/** Cookies `rc_kind`/`rc_seen`: só o servidor os lê; para a equipa também morrem ao fechar. */
export function markerCookieOptions(kind: SessionKind) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    ...(kind === "client" ? { maxAge: 400 * 24 * 60 * 60 } : {}),
  };
}

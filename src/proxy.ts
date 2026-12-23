import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { isProtectedPath, LOGIN_PATH } from "@/lib/auth/routes";
import { clean } from "@/lib/supabase/env";
import { routeByHost } from "@/lib/site/hosts";
import { BOOKING_COOKIE, bookingCookieFor } from "@/lib/site/booking-cookie";
import {
  cookieOptionsFor,
  KIND_COOKIE,
  markerCookieOptions,
  parseKind,
  SEEN_COOKIE,
  sessionDecision,
} from "@/lib/auth/session-policy";

/**
 * Corre antes de cada página:
 *  0. separa os endereços: rclinicvagos.pt = site, agenda.rclinicvagos.pt = plataforma;
 *  1. renova a sessão do Supabase (cookies) quando está quase a expirar;
 *  2. manda para a página de entrada quem tenta abrir a área da equipa sem sessão;
 *  3. termina sessões paradas há muito tempo (equipa: 1 h; clientes: 30 dias).
 * A verificação completa (2.º fator, pertencer à equipa) é feita no layout da equipa.
 */
export async function proxy(request: NextRequest) {
  const elsewhere = routeByHost(
    request.headers.get("host"),
    request.nextUrl.pathname,
    request.nextUrl.search,
    clean(process.env.NEXT_PUBLIC_SITE_URL),
  );
  if (elsewhere) return NextResponse.redirect(elsewhere, 307);

  const url = clean(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const key = clean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  const protectedPath = isProtectedPath(request.nextUrl.pathname);

  if (!url || !key) {
    // Sem Supabase configurado (ex.: pré-visualização sem variáveis): área da equipa fechada.
    return protectedPath ? redirectToLogin(request) : NextResponse.next();
  }

  const path = request.nextUrl.pathname;
  const clientPath = path === "/cliente" || path.startsWith("/cliente/");
  // Tipo de conta: o cookie que a entrada grava; para sessões antigas, deduz-se pela página.
  const kind =
    parseKind(request.cookies.get(KIND_COOKIE)?.value) ??
    (protectedPath ? "staff" : clientPath ? "client" : null);

  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet)
          request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet)
          response.cookies.set(name, value, cookieOptionsFor(kind, options));
        for (const [k, v] of Object.entries(headers ?? {}))
          response.headers.set(k, v);
      },
    },
  });

  const { data } = await supabase.auth.getClaims();

  if (!data?.claims && protectedPath) {
    return redirectToLogin(request);
  }

  if (data?.claims && kind) {
    const now = Date.now();
    const decision = sessionDecision({
      kind,
      seen: request.cookies.get(SEEN_COOKIE)?.value,
      now,
    });
    if (decision === "expired") {
      // Só neste navegador (não fecha as sessões noutros aparelhos).
      await supabase.auth.signOut({ scope: "local" });
      const loginPage =
        protectedPath || (clientPath && !isClientLoginPage(path))
          ? expiredRedirect(request, kind)
          : null;
      const out = loginPage ?? NextResponse.next({ request });
      for (const c of response.cookies.getAll()) out.cookies.set(c);
      out.cookies.delete(KIND_COOKIE);
      out.cookies.delete(SEEN_COOKIE);
      return out;
    }
    if (decision === "touch")
      response.cookies.set(SEEN_COOKIE, String(now), markerCookieOptions(kind));
    if (!request.cookies.get(KIND_COOKIE))
      response.cookies.set(KIND_COOKIE, kind, markerCookieOptions(kind));
  }
  rememberBooking(request, response, Boolean(data?.claims));
  return response;
}

/**
 * «Marcar fisioterapia» no site → /cliente/marcar?especialidade=fisioterapia. Quem ainda
 * não entrou passa pela entrada; a especialidade fica guardada 30 min neste navegador
 * (só o endereço da especialidade, nada do cliente) para continuar depois de entrar.
 * Já com sessão, abrir a página de marcar apaga-a (já lá chegou).
 */
function rememberBooking(
  request: NextRequest,
  response: NextResponse,
  signedIn: boolean,
) {
  if (request.nextUrl.pathname !== "/cliente/marcar") return;
  if (signedIn) {
    if (request.cookies.get(BOOKING_COOKIE))
      response.cookies.set(BOOKING_COOKIE, "", { path: "/cliente", maxAge: 0 });
    return;
  }
  const value = bookingCookieFor(
    request.nextUrl.searchParams.get("especialidade"),
    request.nextUrl.searchParams.get("profissional"),
  );
  if (!value) return;
  response.cookies.set(BOOKING_COOKIE, value, {
    path: "/cliente",
    maxAge: 30 * 60,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
}

function isClientLoginPage(path: string) {
  return ["/cliente/entrar", "/cliente/criar-conta", "/cliente/recuperar"].some(
    (p) => path === p || path.startsWith(`${p}/`),
  );
}

/** A sessão terminou por estar parada: volta à entrada com um aviso. */
function expiredRedirect(request: NextRequest, kind: "staff" | "client") {
  const dest = request.nextUrl.clone();
  dest.search = "";
  if (kind === "staff") {
    dest.pathname = LOGIN_PATH;
    if (isProtectedPath(request.nextUrl.pathname))
      dest.searchParams.set("next", request.nextUrl.pathname);
  } else {
    dest.pathname = "/cliente/entrar";
  }
  dest.searchParams.set("expirou", "1");
  return NextResponse.redirect(dest);
}

function redirectToLogin(request: NextRequest) {
  const dest = request.nextUrl.clone();
  dest.pathname = LOGIN_PATH;
  dest.search = "";
  dest.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(dest);
}

export const config = {
  matcher: [
    // Tudo menos ficheiros estáticos, ícones e fotografias do site (servem em qualquer
    // endereço e ficam em cache: sem sessão nem cookies)
    "/((?!_next/static|_next/image|icons/|brand/|fotos/|icon.svg|apple-icon.png|manifest.webmanifest|favicon.ico).*)",
  ],
};

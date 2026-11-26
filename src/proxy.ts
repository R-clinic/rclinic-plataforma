import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { isProtectedPath, LOGIN_PATH } from "@/lib/auth/routes";
import { clean } from "@/lib/supabase/env";
import { routeByHost } from "@/lib/site/hosts";

/**
 * Corre antes de cada página:
 *  0. separa os endereços: rclinicvagos.pt = site, agenda.rclinicvagos.pt = plataforma;
 *  1. renova a sessão do Supabase (cookies) quando está quase a expirar;
 *  2. manda para a página de entrada quem tenta abrir a área da equipa sem sessão.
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
          response.cookies.set(name, value, options);
        for (const [k, v] of Object.entries(headers ?? {}))
          response.headers.set(k, v);
      },
    },
  });

  const { data } = await supabase.auth.getClaims();

  if (!data?.claims && protectedPath) {
    return redirectToLogin(request);
  }
  return response;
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
    // Tudo menos ficheiros estáticos e ícones
    "/((?!_next/static|_next/image|icons/|brand/|icon.svg|apple-icon.png|manifest.webmanifest|favicon.ico).*)",
  ],
};

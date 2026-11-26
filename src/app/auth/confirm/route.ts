import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

/**
 * Destino dos links enviados por email (convite e recuperação de palavra-passe).
 * O Supabase pode mandar o link de três formas:
 *  - `?token_hash=…&type=…` (os nossos modelos de email);
 *  - `?code=…` (email padrão, pedido feito neste navegador);
 *  - `#access_token=…` (email padrão de convite) — a parte depois do "#" não
 *    chega ao servidor, por isso segue para /auth/continuar, que a lê no navegador.
 * Em todos os casos, a seguir vai-se definir a palavra-passe.
 */
const ALLOWED: EmailOtpType[] = ["invite", "recovery"];

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;
  const code = params.get("code");

  const fail = new URL("/entrar?erro=link", request.url);
  const done = new URL("/definir-palavra-passe", request.url);
  const supabase = await createClient();

  if (tokenHash) {
    if (!type || !ALLOWED.includes(type)) return NextResponse.redirect(fail);
    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    });
    return NextResponse.redirect(error ? fail : done);
  }

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    return NextResponse.redirect(error ? fail : done);
  }

  if (params.get("error_description") || params.get("error")) {
    return NextResponse.redirect(fail);
  }

  // Sem nada na morada: o token vem depois do "#" (o navegador mantém-no).
  return NextResponse.redirect(new URL("/auth/continuar", request.url));
}

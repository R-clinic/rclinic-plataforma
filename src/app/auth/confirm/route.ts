import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/auth/routes";
import { markSession } from "@/lib/auth/session-marks";

/**
 * Destino dos links enviados por email (convite e recuperação de palavra-passe)
 * e do regresso de «Continuar com Google/Apple» (`?code=…&via=oauth`).
 * O Supabase pode mandar o link de três formas:
 *  - `?token_hash=…&type=…` (os nossos modelos de email);
 *  - `?code=…` (email padrão, pedido feito neste navegador);
 *  - `#access_token=…` (email padrão de convite) — a parte depois do "#" não
 *    chega ao servidor, por isso segue para /auth/continuar, que a lê no navegador.
 * Convite/recuperação → definir a palavra-passe; confirmação de conta de cliente → `next`
 * (ex.: /cliente).
 */
const ALLOWED: EmailOtpType[] = ["invite", "recovery", "signup", "email"];

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;
  const code = params.get("code");

  const next = params.get("next");
  const fail = new URL(
    next?.startsWith("/cliente")
      ? "/cliente/entrar?erro=link"
      : "/entrar?erro=link",
    request.url,
  );
  const isSignup = type === "signup" || type === "email";
  const done = new URL(
    next || isSignup ? safeNext(next, "/cliente") : "/definir-palavra-passe",
    request.url,
  );
  // Links de cliente (criar conta, entrar por link) → sessão de cliente; convite/recuperação → equipa.
  const kind = next?.startsWith("/cliente") || isSignup ? "client" : "staff";
  const supabase = await createClient({ kind });

  if (tokenHash) {
    if (!type || !ALLOWED.includes(type)) return NextResponse.redirect(fail);
    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    });
    if (!error) await markSession(kind);
    return NextResponse.redirect(error ? fail : done);
  }

  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return NextResponse.redirect(fail);
    // Google/Apple só para clientes: uma conta da equipa não entra assim
    // (a equipa entra sempre com palavra-passe e bloqueio de tentativas).
    if (params.get("via") === "oauth") {
      const { data: staff } = await supabase
        .from("staff_members")
        .select("id")
        .eq("user_id", data.user.id)
        .maybeSingle();
      if (staff) {
        await supabase.auth.signOut({ scope: "local" });
        return NextResponse.redirect(
          new URL("/cliente/entrar?erro=equipa", request.url),
        );
      }
    }
    await markSession(kind);
    return NextResponse.redirect(done);
  }

  if (params.get("error_description") || params.get("error")) {
    return NextResponse.redirect(fail);
  }

  // Sem nada na morada: o token vem depois do "#" (o navegador mantém-no).
  const cont = new URL("/auth/continuar", request.url);
  if (next) cont.searchParams.set("next", safeNext(next, "/cliente"));
  return NextResponse.redirect(cont);
}

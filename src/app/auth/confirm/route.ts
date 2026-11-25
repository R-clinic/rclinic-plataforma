import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

/**
 * Destino dos links enviados por email (convite e recuperação de palavra-passe).
 * Troca o token do link por uma sessão e segue para definir a palavra-passe.
 */
const ALLOWED: EmailOtpType[] = ["invite", "recovery"];

export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type") as EmailOtpType | null;

  const fail = new URL("/entrar?erro=link", request.url);
  if (!tokenHash || !type || !ALLOWED.includes(type))
    return NextResponse.redirect(fail);

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({
    type,
    token_hash: tokenHash,
  });
  if (error) return NextResponse.redirect(fail);

  return NextResponse.redirect(new URL("/definir-palavra-passe", request.url));
}

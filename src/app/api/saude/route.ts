import { NextResponse } from "next/server";
import { connection } from "next/server";
import { clean } from "@/lib/supabase/env";

/**
 * Diagnóstico simples: a app consegue falar com o Supabase?
 * Só mostra informação pública (endereço do projeto e tipo de chave).
 * Nunca mostra chaves, emails ou dados de pessoas.
 */
export async function GET() {
  await connection();
  const url = clean(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const key = clean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";

  let host: string | null = null;
  try {
    host = url ? new URL(url).host : null;
  } catch {
    host = "inválido";
  }

  let auth: { ok: boolean; status?: number; erro?: string } = { ok: false };
  if (url && key && host && host !== "inválido") {
    try {
      const res = await fetch(`${url}/auth/v1/settings`, {
        headers: { apikey: key },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      auth = { ok: res.ok, status: res.status };
    } catch (e) {
      auth = { ok: false, erro: e instanceof Error ? e.name : "desconhecido" };
    }
  }

  return NextResponse.json(
    {
      supabase: {
        endereco_configurado: Boolean(url),
        endereco_host: host,
        endereco_tinha_espacos: rawUrl !== rawUrl.trim(),
        chave_configurada: Boolean(key),
        tipo_chave: key ? key.split("_").slice(0, 2).join("_") : null,
        chave_secreta_configurada: Boolean(
          clean(process.env.SUPABASE_SECRET_KEY),
        ),
        autenticacao: auth,
      },
      site: clean(process.env.NEXT_PUBLIC_SITE_URL) ?? null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

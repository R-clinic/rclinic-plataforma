/**
 * Variáveis de ambiente do Supabase. Lidas só quando são precisas (nunca no
 * arranque), para a build não falhar onde ainda não estão definidas.
 */
/** Tira espaços e mudanças de linha que fiquem coladas ao copiar valores para a Vercel. */
export function clean(value: string | undefined): string | undefined {
  const v = value?.trim();
  return v ? v : undefined;
}

function required(name: string, raw: string | undefined): string {
  const value = clean(raw);
  if (!value) {
    throw new Error(
      `Variável de ambiente em falta: ${name} (ver .env.example)`,
    );
  }
  return value;
}

export function supabaseUrl(): string {
  return required(
    "NEXT_PUBLIC_SUPABASE_URL",
    process.env.NEXT_PUBLIC_SUPABASE_URL,
  );
}

export function supabasePublishableKey(): string {
  return required(
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}

export function siteUrl(): string {
  return (
    clean(process.env.NEXT_PUBLIC_SITE_URL) ?? "http://localhost:3000"
  ).replace(/\/$/, "");
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    clean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    clean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
  );
}

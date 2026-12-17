/**
 * Entrar na área de cliente com Google ou Apple.
 * Só aparecem os botões dos fornecedores ligados na variável `CLIENT_OAUTH_PROVIDERS`
 * (ex.: "google" ou "google,apple"), depois de configurados no Supabase.
 */
export const OAUTH_PROVIDERS = ["google", "apple"] as const;
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];

export const OAUTH_LABELS: Record<OAuthProvider, string> = {
  google: "Continuar com Google",
  apple: "Continuar com Apple",
};

export function isOAuthProvider(v: unknown): v is OAuthProvider {
  return (OAUTH_PROVIDERS as readonly unknown[]).includes(v);
}

/** "google, Apple ,x" → ["google", "apple"] (sem repetidos, pela ordem fixa). */
export function parseOAuthProviders(raw: string | undefined): OAuthProvider[] {
  const asked = new Set(
    (raw ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
  return OAUTH_PROVIDERS.filter((p) => asked.has(p));
}

/**
 * Ligação à API do Moloni (https://www.moloni.pt/dev/). Só no servidor: as chaves vêm das
 * variáveis MOLONI_* e nunca chegam ao navegador. Sem elas, `moloniFromEnv()` devolve null
 * e a app fica em modo de teste (nada é emitido).
 *
 * Autenticação: pedido `grant` com utilizador e palavra-passe → access_token (1 h) e
 * refresh_token (14 dias). Todos os pedidos são POST com o token no endereço.
 */
import { clean } from "@/lib/supabase/env";

export type MoloniCreds = {
  clientId: string;
  clientSecret: string;
  username: string;
  password: string;
};

const API = "https://api.moloni.pt/v1";

export function moloniCredsFromEnv(
  env: Record<string, string | undefined> = process.env,
): MoloniCreds | null {
  const clientId = clean(env.MOLONI_CLIENT_ID);
  const clientSecret = clean(env.MOLONI_CLIENT_SECRET);
  const username = clean(env.MOLONI_USERNAME);
  const password = clean(env.MOLONI_PASSWORD);
  if (!clientId || !clientSecret || !username || !password) return null;
  return { clientId, clientSecret, username, password };
}

/** Erro do Moloni. `retry`: falha passageira (rede, servidor), vale a pena tentar outra vez. */
export class MoloniError extends Error {
  constructor(
    message: string,
    readonly retry: boolean,
  ) {
    super(message);
  }
}

type Token = { access: string; refresh: string; expires: number };
// Um token por processo (as funções da Vercel reaproveitam-no enquanto estão quentes).
const tokens = new Map<string, Token>();

export type MoloniClient = {
  call<T = unknown>(path: string, body?: Record<string, unknown>): Promise<T>;
};

/** Texto curto do erro, sem valores (o Moloni devolve códigos e nomes de campos). */
export function describeMoloniError(data: unknown): string {
  if (Array.isArray(data)) {
    const parts = data
      .slice(0, 4)
      .map((e) =>
        typeof e === "object" && e
          ? String(
              (e as Record<string, unknown>).description ??
                (e as Record<string, unknown>).code ??
                "",
            )
          : String(e),
      )
      .filter(Boolean);
    return `Moloni recusou: ${parts.join("; ") || "erro sem descrição"}`.slice(
      0,
      250,
    );
  }
  if (data && typeof data === "object") {
    const o = data as Record<string, unknown>;
    if (o.error)
      return `Moloni: ${String(o.error_description ?? o.error)}`.slice(0, 250);
  }
  return "Moloni: resposta inesperada.";
}

export function createMoloni(
  creds: MoloniCreds,
  fetchImpl: typeof fetch = fetch,
): MoloniClient {
  async function request(url: string, init?: RequestInit): Promise<unknown> {
    let res: Response;
    try {
      res = await fetchImpl(url, {
        ...init,
        signal: AbortSignal.timeout(20_000),
        cache: "no-store",
      });
    } catch {
      throw new MoloniError("Sem ligação ao Moloni (tempo esgotado).", true);
    }
    if (res.status >= 500)
      throw new MoloniError(`Moloni indisponível (${res.status}).`, true);
    let data: unknown;
    try {
      data = await res.json();
    } catch {
      throw new MoloniError("Moloni: resposta inválida.", true);
    }
    if (res.status >= 400) {
      const e = new MoloniError(describeMoloniError(data), false);
      (e as MoloniError & { auth?: boolean }).auth = true;
      throw e;
    }
    return data;
  }

  async function grant(params: Record<string, string>): Promise<Token> {
    const q = new URLSearchParams({
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      ...params,
    });
    const data = (await request(`${API}/grant/?${q}`)) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    };
    if (!data?.access_token)
      throw new MoloniError("Moloni: não foi possível entrar.", false);
    const t: Token = {
      access: data.access_token,
      refresh: data.refresh_token ?? "",
      // Renova um minuto antes de expirar.
      expires: Date.now() + ((data.expires_in ?? 3600) - 60) * 1000,
    };
    tokens.set(creds.username, t);
    return t;
  }

  async function token(force = false): Promise<string> {
    const cur = tokens.get(creds.username);
    if (!force && cur && cur.expires > Date.now()) return cur.access;
    if (cur?.refresh) {
      try {
        return (
          await grant({
            grant_type: "refresh_token",
            refresh_token: cur.refresh,
          })
        ).access;
      } catch {
        // refresh_token caducado: entra de novo.
      }
    }
    return (
      await grant({
        grant_type: "password",
        username: creds.username,
        password: creds.password,
      })
    ).access;
  }

  return {
    async call<T>(path: string, body: Record<string, unknown> = {}) {
      const send = async (access: string) =>
        request(
          `${API}/${path}/?access_token=${encodeURIComponent(access)}&json=true&human_errors=true`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          },
        );
      let data: unknown;
      try {
        data = await send(await token());
      } catch (e) {
        // Token recusado: entra de novo e tenta uma vez.
        if ((e as { auth?: boolean }).auth)
          data = await send(await token(true));
        else throw e;
      }
      return data as T;
    },
  };
}

export function moloniFromEnv(
  env: Record<string, string | undefined> = process.env,
): MoloniClient | null {
  const creds = moloniCredsFromEnv(env);
  return creds ? createMoloni(creds) : null;
}

/** Só para os testes: esquecer os tokens guardados. */
export function resetMoloniTokens() {
  tokens.clear();
}

import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type PortalMe = {
  fullName: string;
  email: string | null;
  phone: string | null;
  birthDate: string | null;
};

/**
 * Em que ponto está o cliente:
 *  - anonymous: não entrou;
 *  - staff:     a conta é da equipa (o portal é só para clientes);
 *  - no_client: entrou, mas ainda não tem ficha (concluir o registo);
 *  - ok:        tudo pronto.
 * `isOpen`: o portal está aberto a clientes (Definições).
 */
export type PortalSession =
  | { state: "anonymous" }
  | { state: "staff" }
  | {
      state: "no_client";
      email: string | null;
      metadata: { fullName?: string; phone?: string; birthDate?: string };
    }
  | { state: "ok"; me: PortalMe; isOpen: boolean; cutoffHours: number };

export const getPortalSession = cache(
  async function getPortalSession(): Promise<PortalSession> {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    const claims = data?.claims;
    if (!claims?.sub) return { state: "anonymous" };

    const { data: staff } = await supabase
      .from("staff_members")
      .select("id")
      .eq("user_id", claims.sub)
      .maybeSingle();
    if (staff) return { state: "staff" };

    const { data: me } = await supabase.rpc("portal_me");
    const row = me?.[0];
    if (!row) {
      const md = (claims.user_metadata ?? {}) as Record<string, unknown>;
      const str = (v: unknown) => (typeof v === "string" ? v : undefined);
      return {
        state: "no_client",
        email: typeof claims.email === "string" ? claims.email : null,
        metadata: {
          fullName: str(md.full_name),
          phone: str(md.phone),
          birthDate: str(md.birth_date),
        },
      };
    }
    return {
      state: "ok",
      isOpen: row.is_open,
      cutoffHours: row.cancel_cutoff_hours,
      me: {
        fullName: row.full_name,
        email: row.email,
        phone: row.phone_e164,
        birthDate: row.birth_date,
      },
    };
  },
);

/** O portal está aberto? (para quem ainda não tem ficha: lê-se pela função pública). */
export async function portalIsOpen(): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("portal_is_open");
  return data === true;
}

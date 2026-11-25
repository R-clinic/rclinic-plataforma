import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type StaffInfo = {
  id: string;
  displayName: string;
  fullName: string;
  roleId: string;
  calendarColor: string;
};

/**
 * Em que ponto está a sessão da pessoa:
 *  - anonymous:    não entrou;
 *  - not_staff:    entrou mas não pertence à equipa (ou está desativada);
 *  - needs_enroll: da equipa, ainda sem app de autenticação configurada;
 *  - needs_verify: da equipa, falta o código desta sessão;
 *  - ok:           tudo confirmado (2.º fator).
 */
export type StaffSession =
  | { state: "anonymous" }
  | { state: "not_staff" }
  | { state: "needs_enroll"; staff: StaffInfo }
  | { state: "needs_verify"; staff: StaffInfo; factorId: string }
  | { state: "ok"; staff: StaffInfo };

export const ROLE_LABELS: Record<string, string> = {
  admin: "Administrador",
  reception: "Receção",
  clinician: "Profissional de saúde",
  pilates_instructor: "Instrutor de Pilates",
};

/** Lida uma vez por pedido (cache do React), mesmo que várias partes da página a usem. */
export const getStaffSession = cache(
  async function getStaffSession(): Promise<StaffSession> {
    const supabase = await createClient();

    const { data: claimsData } = await supabase.auth.getClaims();
    const claims = claimsData?.claims;
    if (!claims?.sub) return { state: "anonymous" };

    // A própria linha da equipa é visível mesmo antes do 2.º fator (ver RLS).
    const { data: row } = await supabase
      .from("staff_members")
      .select("id, display_name, full_name, role_id, calendar_color")
      .eq("user_id", claims.sub)
      .eq("is_active", true)
      .maybeSingle();
    if (!row) return { state: "not_staff" };

    const staff: StaffInfo = {
      id: row.id,
      displayName: row.display_name,
      fullName: row.full_name,
      roleId: row.role_id,
      calendarColor: row.calendar_color,
    };

    // 2.º fator só quando a base de dados o exige (por agora, não exige).
    const { data: requireMfa } = await supabase.rpc("auth_requires_mfa");
    if (requireMfa === false) return { state: "ok", staff };

    const { data: factors } = await supabase.auth.mfa.listFactors();
    const verified = factors?.all.find(
      (f) => f.factor_type === "totp" && f.status === "verified",
    );
    if (!verified) return { state: "needs_enroll", staff };

    if (claims.aal !== "aal2")
      return { state: "needs_verify", staff, factorId: verified.id };

    return { state: "ok", staff };
  },
);

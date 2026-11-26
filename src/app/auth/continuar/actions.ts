"use server";

import { createClient } from "@/lib/supabase/server";

/** Guarda a sessão vinda de um link de email (formato "#access_token=…"). */
export async function adoptSession(
  accessToken: string,
  refreshToken: string,
): Promise<{ ok: boolean }> {
  if (
    typeof accessToken !== "string" ||
    typeof refreshToken !== "string" ||
    accessToken.length > 4096 ||
    refreshToken.length > 512 ||
    !accessToken ||
    !refreshToken
  ) {
    return { ok: false };
  }
  const supabase = await createClient();
  // setSession valida o token junto do Supabase antes de o aceitar.
  const { error } = await supabase.auth.setSession({
    access_token: accessToken,
    refresh_token: refreshToken,
  });
  return { ok: !error };
}

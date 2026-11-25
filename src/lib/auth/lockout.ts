import "server-only";
import { createHash } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

/** O email nunca é guardado em texto: só o resumo SHA-256 (minimização de dados). */
export function emailHash(email: string): string {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
}

const timeFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  hour: "2-digit",
  minute: "2-digit",
});

export function lockedMessage(until: string | Date): string {
  return `Demasiadas tentativas erradas. Por segurança, esta conta está bloqueada até às ${timeFmt.format(new Date(until))}.`;
}

/** Até quando a conta está bloqueada (null = não está, ou o controlo não está disponível). */
export async function lockedUntil(email: string): Promise<string | null> {
  const admin = createAdminClient();
  if (!admin) return null;
  const { data, error } = await admin.rpc("login_locked_until", {
    p_email_hash: emailHash(email),
  });
  if (error) {
    console.error("Controlo de bloqueio indisponível:", error.code);
    return null;
  }
  return data ?? null;
}

/** Regista o resultado da tentativa. Devolve o bloqueio se esta falha o ativou. */
export async function registerAttempt(
  email: string,
  success: boolean,
): Promise<string | null> {
  const admin = createAdminClient();
  if (!admin) return null;
  const { data, error } = await admin.rpc("login_register_attempt", {
    p_email_hash: emailHash(email),
    p_success: success,
  });
  if (error) {
    console.error("Registo de tentativa falhou:", error.code);
    return null;
  }
  return data ?? null;
}

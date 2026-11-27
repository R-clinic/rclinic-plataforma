"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/supabase/env";
import { authErrorMessage } from "@/lib/auth/errors";
import { passwordProblems } from "@/lib/auth/password";
import {
  lockedMessage,
  lockedUntil,
  registerAttempt,
} from "@/lib/auth/lockout";
import { LOGIN_PATH, safeNext } from "@/lib/auth/routes";
import { clearSessionMarks, markSession } from "@/lib/auth/session-marks";

export type FormState = {
  error?: string;
  problems?: string[];
  message?: string;
};

export type EnrollState =
  | { status: "ready"; factorId: string; qrCode: string; secret: string }
  | { status: "error"; error: string }
  | { status: "already_done" };

function field(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
}

function withNext(path: string, next: string) {
  return `${path}?next=${encodeURIComponent(next)}`;
}

/** Passo 1: email + palavra-passe. */
export async function signInAction(
  _prev: FormState,
  fd: FormData,
): Promise<FormState> {
  const email = field(fd, "email").trim().toLowerCase();
  const password = field(fd, "password");
  const next = safeNext(field(fd, "next"));
  if (!email || !password)
    return { error: "Preenche o email e a palavra-passe." };

  // Conta bloqueada por demasiadas tentativas erradas?
  const locked = await lockedUntil(email);
  if (locked) return { error: lockedMessage(locked) };

  // Equipa: cookies de sessão (acabam ao fechar o navegador) e 1 h sem uso.
  const supabase = await createClient({ kind: "staff" });
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (error || !data.user) {
    if (error?.code === "invalid_credentials") {
      const nowLocked = await registerAttempt(email, false);
      if (nowLocked) return { error: lockedMessage(nowLocked) };
    } else if (error) {
      // Só o tipo de erro (nunca o email nem a palavra-passe), para diagnóstico nos registos.
      console.error("Entrada falhou:", {
        name: error.name,
        code: error.code,
        status: error.status,
      });
    }
    return { error: authErrorMessage(error) };
  }

  const { data: staff } = await supabase
    .from("staff_members")
    .select("id")
    .eq("user_id", data.user.id)
    .eq("is_active", true)
    .maybeSingle();
  if (!staff) {
    await supabase.auth.signOut();
    await clearSessionMarks();
    return { error: "Esta conta não tem acesso à área da equipa." };
  }

  await registerAttempt(email, true);
  await markSession("staff");

  // 2.º fator: só se a base de dados o exigir (private.auth_settings.require_mfa).
  const { data: requireMfa } = await supabase.rpc("auth_requires_mfa");
  if (requireMfa === false) redirect(next);

  const { data: factors } = await supabase.auth.mfa.listFactors();
  const hasFactor = factors?.all.some(
    (f) => f.factor_type === "totp" && f.status === "verified",
  );
  redirect(
    withNext(hasFactor ? "/entrar/codigo" : "/entrar/configurar-codigo", next),
  );
}

/** Passo 2a (primeira vez): cria o código QR para a app de autenticação. */
export async function startEnrollmentAction(): Promise<EnrollState> {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  if (!claimsData?.claims)
    return { status: "error", error: "A sessão terminou. Volta a entrar." };

  const { data: factors } = await supabase.auth.mfa.listFactors();
  if (
    factors?.all.some(
      (f) => f.factor_type === "totp" && f.status === "verified",
    )
  ) {
    return { status: "already_done" };
  }
  // Tentativas anteriores não concluídas: apaga, para não acumular.
  for (const f of factors?.all ?? []) {
    if (f.factor_type === "totp" && f.status === "unverified") {
      await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    issuer: "Rclinic",
    friendlyName: "App de autenticação",
  });
  if (error || !data)
    return { status: "error", error: authErrorMessage(error) };
  return {
    status: "ready",
    factorId: data.id,
    qrCode: data.totp.qr_code,
    secret: data.totp.secret,
  };
}

/** Passo 2b (primeira vez): confirma o primeiro código e ativa o 2.º fator. */
export async function confirmEnrollmentAction(
  _prev: FormState,
  fd: FormData,
): Promise<FormState> {
  const factorId = field(fd, "factorId");
  const code = field(fd, "code").replace(/\s/g, "");
  const next = safeNext(field(fd, "next"));
  if (!/^\d{6}$/.test(code)) return { error: "O código tem 6 algarismos." };

  const supabase = await createClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify({
    factorId,
    code,
  });
  if (error) return { error: authErrorMessage(error) };
  redirect(next);
}

/** Passo 2 (vezes seguintes): código da app de autenticação. */
export async function verifyCodeAction(
  _prev: FormState,
  fd: FormData,
): Promise<FormState> {
  const code = field(fd, "code").replace(/\s/g, "");
  const next = safeNext(field(fd, "next"));
  if (!/^\d{6}$/.test(code)) return { error: "O código tem 6 algarismos." };

  const supabase = await createClient();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const factor = factors?.all.find(
    (f) => f.factor_type === "totp" && f.status === "verified",
  );
  if (!factor) redirect(withNext("/entrar/configurar-codigo", next));

  const { error } = await supabase.auth.mfa.challengeAndVerify({
    factorId: factor.id,
    code,
  });
  if (error) return { error: authErrorMessage(error) };
  redirect(next);
}

/** Esqueci-me da palavra-passe: envia o link (a resposta é igual exista ou não a conta). */
export async function requestResetAction(
  _prev: FormState,
  fd: FormData,
): Promise<FormState> {
  const email = field(fd, "email").trim().toLowerCase();
  if (!email) return { error: "Escreve o teu email." };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${siteUrl()}/auth/confirm`,
  });
  if (error && (error.status === 429 || error.code?.startsWith("over_"))) {
    return { error: authErrorMessage(error) };
  }
  return {
    message:
      "Se o email tiver uma conta, vais receber um link para definir uma nova palavra-passe.",
  };
}

/** Definir palavra-passe (convite ou recuperação). */
export async function setPasswordAction(
  _prev: FormState,
  fd: FormData,
): Promise<FormState> {
  const password = field(fd, "password");
  const confirm = field(fd, "confirm");
  const problems = passwordProblems(password);
  if (problems.length)
    return { error: "A palavra-passe ainda não cumpre as regras.", problems };
  if (password !== confirm)
    return { error: "As duas palavras-passe não são iguais." };

  const supabase = await createClient();
  const { data: updated, error } = await supabase.auth.updateUser({ password });
  if (error) return { error: authErrorMessage(error) };

  // Clientes do portal seguem para a área de cliente.
  const { data: staffRow } = await supabase
    .from("staff_members")
    .select("id")
    .eq("user_id", updated.user.id)
    .eq("is_active", true)
    .maybeSingle();
  if (!staffRow) redirect("/cliente");

  const { data: requireMfa } = await supabase.rpc("auth_requires_mfa");
  if (requireMfa === false) redirect("/agenda");

  const { data: factors } = await supabase.auth.mfa.listFactors();
  const hasFactor = factors?.all.some(
    (f) => f.factor_type === "totp" && f.status === "verified",
  );
  redirect(hasFactor ? "/agenda" : "/entrar/configurar-codigo");
}

export async function signOutAction(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  await clearSessionMarks();
  redirect(LOGIN_PATH);
}

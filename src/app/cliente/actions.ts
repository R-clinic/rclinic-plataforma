"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/supabase/env";
import { authErrorMessage } from "@/lib/auth/errors";
import { isOAuthProvider, parseOAuthProviders } from "@/lib/auth/oauth";
import { clearSessionMarks, markSession } from "@/lib/auth/session-marks";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  lockedMessage,
  lockedUntil,
  registerAttempt,
} from "@/lib/auth/lockout";
import { isUuid } from "@/lib/agenda/booking";
import { normalizePhone } from "@/lib/phone";
import { parseBookingPayment, type BookingPayment } from "@/lib/payments/rules";
import { ageOn } from "@/lib/clients/form";
import { dateKeyOf, isDateKey } from "@/lib/time/lisbon";
import {
  parseSignUp,
  portalErrorMessage,
  type SignUpErrors,
} from "@/lib/portal/rules";

export type SignUpState = {
  errors?: SignUpErrors;
  error?: string;
  sentTo?: string;
  /** O que foi escrito (sem palavras-passe), para não se perder depois de um erro. */
  values?: {
    fullName: string;
    email: string;
    phone: string;
    birthDate: string;
    privacy: boolean;
  };
};
export type SimpleState = { error?: string; message?: string };
export type CodeState = {
  step: "email" | "code";
  email?: string;
  error?: string;
};

function field(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
}

// ---------------------------------------------------------------------------
// Conta
// ---------------------------------------------------------------------------
export async function clientSignUpAction(
  _prev: SignUpState,
  fd: FormData,
): Promise<SignUpState> {
  const values = {
    fullName: field(fd, "fullName"),
    email: field(fd, "email"),
    phone: field(fd, "phone"),
    birthDate: field(fd, "birthDate"),
    privacy: field(fd, "privacy") === "on",
  };
  const parsed = parseSignUp(
    {
      ...values,
      password: field(fd, "password"),
      confirm: field(fd, "confirm"),
    },
    dateKeyOf(new Date()),
  );
  if (!parsed.ok)
    return {
      errors: parsed.errors,
      error: "Corrige os campos assinalados.",
      values,
    };

  const supabase = await createClient();
  const { data: open } = await supabase.rpc("portal_is_open");
  if (open !== true)
    return {
      error: "O portal ainda não está aberto. Volte em breve.",
      values,
    };

  const { error } = await supabase.auth.signUp({
    email: parsed.email,
    password: parsed.password,
    options: {
      emailRedirectTo: `${siteUrl()}/auth/confirm?next=/cliente`,
      // Guardado na conta só até a ficha ser criada (sem dados de saúde).
      data: {
        full_name: parsed.fullName,
        phone: parsed.phone,
        birth_date: parsed.birthDate,
      },
    },
  });
  // Por segurança a resposta é igual exista ou não já uma conta com este email.
  if (error && (error.status === 429 || error.code?.startsWith("over_")))
    return { error: authErrorMessage(error), values };
  if (error && error.code !== "user_already_exists")
    return { error: authErrorMessage(error), values };
  return { sentTo: parsed.email };
}

export async function clientSignInAction(
  _prev: SimpleState,
  fd: FormData,
): Promise<SimpleState> {
  const email = field(fd, "email").trim().toLowerCase();
  const password = field(fd, "password");
  if (!email || !password)
    return { error: "Preencha o email e a palavra-passe." };

  const locked = await lockedUntil(email);
  if (locked) return { error: lockedMessage(locked) };

  const supabase = await createClient({ kind: "client" });
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (error || !data.user) {
    if (error?.code === "invalid_credentials") {
      const nowLocked = await registerAttempt(email, false);
      if (nowLocked) return { error: lockedMessage(nowLocked) };
    }
    return { error: authErrorMessage(error) };
  }
  await registerAttempt(email, true);

  if (await isStaffUser(supabase, data.user.id)) {
    await supabase.auth.signOut();
    await clearSessionMarks();
    return { error: "Esta conta é da equipa: entre pela área da equipa." };
  }
  await markSession("client");
  redirect("/cliente");
}

export async function clientSignOutAction(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  await clearSessionMarks();
  redirect("/cliente/entrar");
}

async function isStaffUser(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
) {
  const { data } = await supabase
    .from("staff_members")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();
  return !!data;
}

/** Concluir o registo: cria (ou liga) a ficha do cliente. */
export async function completeProfileAction(
  _prev: SimpleState,
  fd: FormData,
): Promise<SimpleState> {
  const fullName = field(fd, "fullName").trim().replace(/\s+/g, " ");
  const phone = normalizePhone(field(fd, "phone"));
  const birthDate = field(fd, "birthDate");
  if (fullName.length < 2) return { error: "Escreva o seu nome completo." };
  if (!phone) return { error: "Telemóvel inválido (ex.: 912 345 678)." };
  if (!isDateKey(birthDate))
    return { error: "Escolha a sua data de nascimento." };
  if (ageOn(birthDate, dateKeyOf(new Date())) < 16)
    return { error: "É preciso ter pelo menos 16 anos para criar conta." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_register", {
    p_full_name: fullName,
    p_phone_e164: phone,
    p_birth_date: birthDate,
  });
  if (error) return { error: portalErrorMessage(error) };
  redirect("/cliente");
}

// ---------------------------------------------------------------------------
// Marcações
// ---------------------------------------------------------------------------
export async function getSlotsAction(
  serviceId: string,
  staffId: string | null,
  day: string,
): Promise<{ ok: true; slots: string[] } | { ok: false; message: string }> {
  if (
    !isUuid(serviceId) ||
    (staffId !== null && !isUuid(staffId)) ||
    !isDateKey(day)
  )
    return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_available_slots", {
    p_service: serviceId,
    // A função aceita null ("qualquer um"); o tipo gerado não o diz.
    p_staff: staffId as string,
    p_day: day,
  });
  if (error) return { ok: false, message: portalErrorMessage(error) };
  return { ok: true, slots: (data ?? []).map((r) => r.starts_at) };
}

export async function bookAction(input: {
  serviceId: string;
  staffId: string | null;
  startsAt: string;
  rescheduleId?: string;
}): Promise<
  { ok: true; payment: BookingPayment | null } | { ok: false; message: string }
> {
  const { serviceId, staffId, startsAt, rescheduleId } = input ?? {};
  if (
    !isUuid(serviceId) ||
    (staffId !== null && !isUuid(staffId)) ||
    Number.isNaN(Date.parse(String(startsAt))) ||
    (rescheduleId !== undefined && !isUuid(rescheduleId))
  )
    return { ok: false, message: "Pedido inválido." };

  const supabase = await createClient();
  if (rescheduleId) {
    const { error } = await supabase.rpc("portal_reschedule", {
      p_appointment: rescheduleId,
      p_staff: staffId as string,
      p_starts_at: startsAt,
    });
    if (error) return { ok: false, message: portalErrorMessage(error) };
    return { ok: true, payment: null };
  }
  const { data: id, error } = await supabase.rpc("portal_book", {
    p_service: serviceId,
    p_staff: staffId as string,
    p_starts_at: startsAt,
  });
  if (error) return { ok: false, message: portalErrorMessage(error) };
  // Pagar ao marcar online: a BD diz se a hora ficou à espera do pagamento.
  const { data: pay } = id
    ? await supabase.rpc("portal_booking_payment", { p_appointment: id })
    : { data: null };
  return { ok: true, payment: parseBookingPayment(pay) };
}

export async function cancelAction(
  id: string,
): Promise<{ ok: boolean; message: string }> {
  if (!isUuid(id)) return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("portal_cancel", { p_appointment: id });
  if (error) return { ok: false, message: portalErrorMessage(error) };
  refresh();
  return { ok: true, message: "Marcação cancelada." };
}

// ---------------------------------------------------------------------------
// Entrar com código por email (sem palavra-passe)
// ---------------------------------------------------------------------------
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Passo 1: envia o código (e um link) para o email. */
export async function clientSendCodeAction(
  _prev: CodeState,
  fd: FormData,
): Promise<CodeState> {
  const email = field(fd, "email").trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 254)
    return { step: "email", error: "Escreva um email válido.", email };

  const locked = await lockedUntil(email);
  if (locked) return { step: "email", error: lockedMessage(locked), email };

  // Contas da equipa nunca entram por código (têm palavra-passe e bloqueio próprios).
  // Mostra-se o mesmo passo seguinte, para não revelar quem é da equipa.
  const admin = createAdminClient();
  if (admin) {
    const { data: staff } = await admin
      .from("staff_members")
      .select("id")
      .ilike("email", email)
      .limit(1);
    if (staff?.length) return { step: "code", email };
  }

  const supabase = await createClient({ kind: "client" });
  // Contas novas só com o portal aberto (quem já tem conta entra sempre).
  const { data: open } = await supabase.rpc("portal_is_open");
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: open === true,
      emailRedirectTo: `${siteUrl()}/auth/confirm?next=/cliente`,
    },
  });
  if (error) {
    if (error.code === "otp_disabled" || error.code === "signup_disabled")
      return {
        step: "email",
        email,
        error:
          "Ainda não há conta com este email e o portal não está aberto a contas novas.",
      };
    if (error.status === 429 || error.code?.startsWith("over_"))
      return {
        step: "email",
        email,
        error:
          "Já pedimos muitos códigos. Espere uns minutos ou entre com a palavra-passe.",
      };
    return { step: "email", email, error: authErrorMessage(error) };
  }
  return { step: "code", email };
}

/** Passo 2: confere o código e entra. */
export async function clientVerifyCodeAction(
  _prev: CodeState,
  fd: FormData,
): Promise<CodeState> {
  const email = field(fd, "email").trim().toLowerCase();
  const code = field(fd, "code").replace(/\s/g, "");
  if (!EMAIL_RE.test(email))
    return { step: "email", error: "Escreva um email válido." };
  if (!/^\d{6,8}$/.test(code))
    return { step: "code", email, error: "O código tem 6 a 8 algarismos." };

  const locked = await lockedUntil(email);
  if (locked) return { step: "code", email, error: lockedMessage(locked) };

  const supabase = await createClient({ kind: "client" });
  const { data, error } = await supabase.auth.verifyOtp({
    email,
    token: code,
    type: "email",
  });
  if (error || !data.user) {
    const nowLocked = await registerAttempt(email, false);
    if (nowLocked)
      return { step: "code", email, error: lockedMessage(nowLocked) };
    return {
      step: "code",
      email,
      error:
        "Código errado ou já expirado. Confere o último email ou pede outro código.",
    };
  }
  await registerAttempt(email, true);
  if (await isStaffUser(supabase, data.user.id)) {
    await supabase.auth.signOut();
    await clearSessionMarks();
    return {
      step: "email",
      error: "Esta conta é da equipa: entre pela área da equipa.",
    };
  }
  await markSession("client");
  redirect("/cliente");
}

/**
 * Entrar ou criar conta com Google/Apple: segue para o fornecedor e volta a
 * /auth/confirm (`via=oauth`), que recusa contas da equipa.
 */
export async function clientOAuthAction(
  provider: string,
): Promise<SimpleState> {
  if (
    !isOAuthProvider(provider) ||
    !parseOAuthProviders(process.env.CLIENT_OAUTH_PROVIDERS).includes(provider)
  )
    return { error: "Esta forma de entrar não está disponível." };
  const supabase = await createClient({ kind: "client" });
  const { data: open } = await supabase.rpc("portal_is_open");
  if (open !== true)
    return { error: "As marcações online ainda não estão abertas." };
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: `${siteUrl()}/auth/confirm?next=/cliente&via=oauth`,
    },
  });
  if (error || !data.url) return { error: authErrorMessage(error) };
  redirect(data.url);
}

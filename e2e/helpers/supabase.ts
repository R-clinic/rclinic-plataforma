import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Acesso de administrador ao Supabase LOCAL para preparar dados de teste.
 * Usa a chave secreta local (variáveis de ambiente), nunca a de produção.
 */
export const hasSupabase = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY,
);

function admin(): SupabaseClient {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
}

export type TestUser = {
  userId: string;
  staffId?: string;
  email: string;
  password: string;
  name: string;
};

/** Cria uma conta de acesso; com `role`, cria também o membro da equipa. */
export async function createTestUser(role?: string): Promise<TestUser> {
  const sb = admin();
  const suffix = randomUUID().slice(0, 8);
  const email = `e2e-${suffix}@teste.pt`;
  const password = `Teste-${suffix}-Aa1`;
  const name = `Teste ${suffix}`;

  const { data, error } = await sb.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error || !data.user)
    throw error ?? new Error("Falhou a criação do utilizador de teste");

  let staffId: string | undefined;
  if (role) {
    const { data: staff, error: staffError } = await sb
      .from("staff_members")
      .insert({
        user_id: data.user.id,
        full_name: name,
        display_name: name,
        email,
        role_id: role,
        // Como na clínica: a receção e o administrador não têm coluna na agenda.
        has_agenda: role === "clinician" || role === "pilates_instructor",
      })
      .select("id")
      .single();
    if (staffError) throw staffError;
    staffId = staff.id;
  }
  return { userId: data.user.id, staffId, email, password, name };
}

export async function deleteTestUser(user: TestUser): Promise<void> {
  const sb = admin();
  if (user.staffId) {
    const { error } = await sb
      .from("staff_members")
      .delete()
      .eq("id", user.staffId);
    if (error)
      throw new Error(`Não apaguei o profissional de teste: ${error.message}`);
  }
  await sb.auth.admin.deleteUser(user.userId);
}

/** Último email recebido no servidor de emails local (Mailpit) para um endereço. */
export async function latestEmailHtml(
  to: string,
  timeoutMs = 15_000,
): Promise<string> {
  const base = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const res = await fetch(
      `${base}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`,
    );
    const list = (await res.json()) as { messages?: { ID: string }[] };
    const id = list.messages?.[0]?.ID;
    if (id) {
      const msg = (await (
        await fetch(`${base}/api/v1/message/${id}`)
      ).json()) as { HTML: string };
      return msg.HTML;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Nenhum email recebido para ${to}`);
}

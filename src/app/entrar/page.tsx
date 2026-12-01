import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { SignInForm } from "@/components/auth/forms";
import { getStaffSession } from "@/lib/auth/staff";
import { safeNext } from "@/lib/auth/routes";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Entrar" };
// Lê a sessão em cada pedido (não pode ser pré-gerada).
export const instant = false;

const ERRORS: Record<string, string> = {
  link: "O link expirou ou já foi usado. Pede um novo.",
  "sem-acesso": "Esta conta não tem acesso à área da equipa.",
};

export default async function SignInPage({
  searchParams,
}: PageProps<"/entrar">) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : null);
  const errorKey = typeof sp.erro === "string" ? sp.erro : "";

  if (isSupabaseConfigured()) {
    const session = await getStaffSession();
    if (session.state === "ok") redirect(next);
  }

  return (
    <AuthShell title="Entrar" subtitle="Entra com o teu email da clínica.">
      {sp.expirou === "1" ? (
        <p role="status" className="mb-4 rounded-xl bg-[#fbf6ec] p-3 text-sm">
          A sessão terminou depois de 1 hora sem uso. Entra outra vez.
        </p>
      ) : null}
      <SignInForm next={next} initialError={ERRORS[errorKey]} />
    </AuthShell>
  );
}

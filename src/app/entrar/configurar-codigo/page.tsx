import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { EnrollForm } from "@/components/auth/forms";
import { getStaffSession } from "@/lib/auth/staff";
import { safeNext } from "@/lib/auth/routes";

export const metadata: Metadata = { title: "Ativar código de segurança" };
export const instant = false;

export default async function EnrollPage({
  searchParams,
}: PageProps<"/entrar/configurar-codigo">) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : null);
  const session = await getStaffSession();

  if (session.state === "anonymous") redirect("/entrar");
  if (session.state === "not_staff") redirect("/entrar?erro=sem-acesso");
  if (session.state === "needs_verify")
    redirect(`/entrar/codigo?next=${encodeURIComponent(next)}`);
  if (session.state === "ok") redirect(next);

  return (
    <AuthShell
      title="Ativar o código de segurança"
      subtitle="Para proteger os dados dos utentes, a equipa entra sempre com palavra-passe e um código do telemóvel."
    >
      <EnrollForm next={next} />
    </AuthShell>
  );
}

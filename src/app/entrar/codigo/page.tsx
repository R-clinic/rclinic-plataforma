import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { VerifyCodeForm } from "@/components/auth/forms";
import { getStaffSession } from "@/lib/auth/staff";
import { safeNext } from "@/lib/auth/routes";

export const metadata: Metadata = { title: "Código de segurança" };
export const instant = false;

export default async function VerifyCodePage({
  searchParams,
}: PageProps<"/entrar/codigo">) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : null);
  const session = await getStaffSession();

  if (session.state === "anonymous") redirect("/entrar");
  if (session.state === "not_staff") redirect("/entrar?erro=sem-acesso");
  if (session.state === "needs_enroll")
    redirect(`/entrar/configurar-codigo?next=${encodeURIComponent(next)}`);
  if (session.state === "ok") redirect(next);

  return (
    <AuthShell
      title="Código de segurança"
      subtitle={`Olá, ${session.staff.displayName}`}
    >
      <VerifyCodeForm next={next} />
    </AuthShell>
  );
}

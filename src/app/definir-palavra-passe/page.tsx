import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { SetPasswordForm } from "@/components/auth/forms";
import { getStaffSession } from "@/lib/auth/staff";

export const metadata: Metadata = { title: "Definir palavra-passe" };
export const instant = false;

export default async function SetPasswordPage() {
  const session = await getStaffSession();

  if (session.state === "anonymous") redirect("/entrar?erro=link");
  if (session.state === "not_staff") redirect("/entrar?erro=sem-acesso");
  // Quem já tem código de segurança confirma-o antes de mudar a palavra-passe.
  if (session.state === "needs_verify")
    redirect("/entrar/codigo?next=/definir-palavra-passe");

  return (
    <AuthShell
      title="Definir palavra-passe"
      subtitle={`Conta de ${session.staff.displayName}`}
    >
      <SetPasswordForm />
    </AuthShell>
  );
}

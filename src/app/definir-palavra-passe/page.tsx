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
  // Clientes do portal também definem aqui a palavra-passe (recuperação).
  // Quem já tem código de segurança confirma-o antes de mudar a palavra-passe.
  if (session.state === "needs_verify")
    redirect("/entrar/codigo?next=/definir-palavra-passe");

  return (
    <AuthShell
      title="Definir palavra-passe"
      subtitle={
        session.state === "not_staff"
          ? "A tua conta"
          : `Conta de ${session.staff.displayName}`
      }
    >
      <SetPasswordForm />
    </AuthShell>
  );
}

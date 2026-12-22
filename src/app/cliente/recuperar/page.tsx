import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { ResetRequestForm } from "@/components/auth/forms";

export const metadata: Metadata = { title: "Recuperar palavra-passe" };

export default function ClientResetPage() {
  return (
    <AuthShell
      audience="client"
      title="Recuperar palavra-passe"
      subtitle="Enviamos-lhe um link por email."
    >
      <ResetRequestForm backHref="/cliente/entrar" />
    </AuthShell>
  );
}

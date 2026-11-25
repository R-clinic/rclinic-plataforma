import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { ResetRequestForm } from "@/components/auth/forms";

export const metadata: Metadata = { title: "Recuperar palavra-passe" };

export default function ResetPage() {
  return (
    <AuthShell
      title="Recuperar palavra-passe"
      subtitle="Enviamos um link para o teu email para definires uma nova."
    >
      <ResetRequestForm />
    </AuthShell>
  );
}

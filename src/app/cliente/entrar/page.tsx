import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { ClientSignInForm } from "@/components/portal/AccountForms";
import { getPortalSession } from "@/lib/portal/session";

export const metadata: Metadata = { title: "Entrar — área de cliente" };
export const instant = false;

export default async function ClientSignInPage({
  searchParams,
}: PageProps<"/cliente/entrar">) {
  const session = await getPortalSession();
  if (session.state === "ok" || session.state === "no_client")
    redirect("/cliente");
  const erro = (await searchParams).erro;
  return (
    <AuthShell
      title="Área de cliente"
      subtitle="Entra para ver e fazer marcações."
    >
      <ClientSignInForm
        initialError={
          erro === "link"
            ? "O link já não é válido. Entra com o teu email e palavra-passe, ou pede um novo."
            : undefined
        }
      />
      <p className="mt-6 text-center text-sm">
        <a href="/entrar" className="text-muted underline">
          Área da equipa
        </a>
      </p>
    </AuthShell>
  );
}

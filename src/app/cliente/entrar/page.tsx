import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { ClientCodeSignIn } from "@/components/portal/AccountForms";
import { getPortalSession } from "@/lib/portal/session";

export const metadata: Metadata = { title: "Entrar — área de cliente" };
export const instant = false;

export default async function ClientSignInPage({
  searchParams,
}: PageProps<"/cliente/entrar">) {
  const session = await getPortalSession();
  if (session.state === "ok" || session.state === "no_client")
    redirect("/cliente");
  const sp = await searchParams;
  return (
    <AuthShell
      audience="client"
      title="Olá! Entra na tua área"
      subtitle="Entra para ver e fazer marcações."
    >
      {sp.expirou === "1" ? (
        <p role="status" className="mb-4 rounded-xl bg-[#fbf6ec] p-3 text-sm">
          A sessão terminou por estar parada há muito tempo. Entra outra vez.
        </p>
      ) : null}
      <ClientCodeSignIn
        initialError={
          sp.erro === "link"
            ? "O link já não é válido. Pede um código novo."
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

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { OAuthButtons, SignUpForm } from "@/components/portal/AccountForms";
import { parseOAuthProviders } from "@/lib/auth/oauth";
import { getPortalSession, portalIsOpen } from "@/lib/portal/session";

export const metadata: Metadata = { title: "Criar conta" };
export const instant = false;

export default async function SignUpPage() {
  const session = await getPortalSession();
  if (session.state === "ok" || session.state === "no_client")
    redirect("/cliente");
  if (!(await portalIsOpen())) {
    return (
      <AuthShell
        audience="client"
        title="Brevemente"
        subtitle="As marcações online estão quase prontas."
      >
        <p>
          Por agora, marca pelo telefone.{" "}
          <Link href="/" className="font-semibold underline">
            Voltar
          </Link>
        </p>
      </AuthShell>
    );
  }
  return (
    <AuthShell
      audience="client"
      title="Criar conta"
      subtitle="Para marcares online na Rclinic."
    >
      <OAuthButtons
        providers={parseOAuthProviders(process.env.CLIENT_OAUTH_PROVIDERS)}
      />
      <SignUpForm />
    </AuthShell>
  );
}

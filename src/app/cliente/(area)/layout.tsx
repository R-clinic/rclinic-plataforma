import type { ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { clientSignOutAction } from "@/app/cliente/actions";
import { portalPaymentsOpen } from "@/lib/payments/queries";
import { getPortalSession } from "@/lib/portal/session";

/** Área de cliente: exige sessão de cliente (a equipa usa a sua própria área). */
export default async function ClientAreaLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await getPortalSession();
  if (session.state === "anonymous") redirect("/cliente/entrar");
  const payments = session.state === "ok" && (await portalPaymentsOpen());

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="flex min-h-16 flex-wrap items-center gap-x-6 gap-y-2 border-b border-[#ece9e2] bg-white px-4 sm:px-6">
        <Link href="/cliente" aria-label="Rclinic — as minhas marcações">
          {/* eslint-disable-next-line @next/next/no-img-element -- SVG estático */}
          <img
            src="/brand/logo-horizontal.svg"
            alt="Rclinic"
            width={378}
            height={142}
            className="h-8 w-auto"
          />
        </Link>
        {session.state === "ok" ? (
          <nav
            aria-label="Área de cliente"
            className="flex flex-1 flex-wrap gap-4 text-sm font-semibold"
          >
            <Link href="/cliente">As minhas marcações</Link>
            <Link href="/cliente/marcar">Marcar</Link>
            <Link href="/cliente/pilates">Pilates</Link>
            {payments ? (
              <Link href="/cliente/pagamentos">Pagamentos</Link>
            ) : null}
            <Link href="/cliente/exercicios">Exercícios</Link>
            <Link href="/cliente/preferencias">Preferências</Link>
          </nav>
        ) : (
          <span className="flex-1" />
        )}
        <form action={clientSignOutAction}>
          <button
            type="submit"
            className="h-11 rounded-[10px] bg-[#f1f4f8] px-3 text-sm font-semibold text-[#083050]"
          >
            Sair
          </button>
        </form>
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5 px-4 py-6 sm:px-6">
        {children}
      </main>
    </div>
  );
}

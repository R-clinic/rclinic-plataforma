import type { ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signOutAction } from "@/app/entrar/actions";
import { getStaffSession, ROLE_LABELS } from "@/lib/auth/staff";

// Área da equipa: lê a sessão em cada pedido.
export const instant = false;

export default async function StaffLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await getStaffSession();
  if (session.state === "anonymous") redirect("/entrar");
  if (session.state === "not_staff") redirect("/entrar?erro=sem-acesso");
  if (session.state === "needs_enroll") redirect("/entrar/configurar-codigo");
  if (session.state === "needs_verify") redirect("/entrar/codigo");

  const { staff } = session;
  const initials = staff.displayName.slice(0, 2).toUpperCase();

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="flex min-h-16 flex-wrap items-center gap-x-7 gap-y-2 border-b border-[#e3e7ec] bg-white px-4 sm:px-6">
        {/* eslint-disable-next-line @next/next/no-img-element -- SVG estático */}
        <img
          src="/brand/logo-horizontal.svg"
          alt="Rclinic"
          width={378}
          height={142}
          className="h-8 w-auto"
        />
        <nav aria-label="Principal" className="flex flex-1 flex-wrap gap-1">
          <Link
            href="/agenda"
            className="text-brand border-accent border-b-[3px] px-3 pt-5 pb-4 font-semibold"
          >
            Agenda
          </Link>
        </nav>
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex size-9 items-center justify-center rounded-full text-sm font-semibold text-white"
            style={{ background: staff.calendarColor }}
          >
            {initials}
          </span>
          <span className="text-sm leading-tight">
            <strong className="block">{staff.displayName}</strong>
            <span className="text-muted">
              {ROLE_LABELS[staff.roleId] ?? staff.roleId}
            </span>
          </span>
          <form action={signOutAction}>
            <button
              type="submit"
              className="h-11 rounded-xl border border-[#d5dbe2] bg-white px-3 text-sm font-semibold"
            >
              Sair
            </button>
          </form>
        </div>
      </header>
      {children}
    </div>
  );
}

import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { signOutAction } from "@/app/entrar/actions";
import { getStaffSession, ROLE_LABELS } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { StaffNav } from "@/components/StaffNav";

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
      <header className="flex min-h-16 flex-wrap items-center gap-x-7 gap-y-2 bg-white px-4 shadow-[0_1px_0_#ebe7de] sm:px-8 print:hidden">
        {/* eslint-disable-next-line @next/next/no-img-element -- SVG estático */}
        <img
          src="/brand/logo-horizontal.svg"
          alt="Rclinic"
          width={378}
          height={142}
          className="h-8 w-auto"
        />
        <StaffNav permissions={[...(await getMyPermissions())]} />
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex size-9 items-center justify-center rounded-full text-[13px] font-bold tracking-wide text-white"
            style={{
              background: staff.calendarColor,
              boxShadow: "0 0 0 2px #ffffff, 0 0 0 3.5px #c89d56",
            }}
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
              className="h-10 rounded-[10px] px-3 text-sm font-semibold text-[#4a5b6b] hover:bg-[#f6f5f1]"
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

import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getStaffSession, ROLE_LABELS } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { StaffHeader } from "@/components/StaffHeader";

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
      <StaffHeader
        permissions={[...(await getMyPermissions())]}
        me={{
          name: staff.displayName,
          role: ROLE_LABELS[staff.roleId] ?? staff.roleId,
          color: staff.calendarColor,
          initials,
        }}
      />
      {children}
    </div>
  );
}

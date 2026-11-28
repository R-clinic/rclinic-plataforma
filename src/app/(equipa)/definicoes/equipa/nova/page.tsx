import type { Metadata } from "next";
import Link from "next/link";
import { StaffForm } from "@/components/settings/StaffForm";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { STAFF_COLORS } from "@/lib/color";
import { listStaff, rolesAndDisciplines } from "@/lib/settings/queries";

export const metadata: Metadata = { title: "Adicionar pessoa" };
export const instant = false;

export default async function NewStaffPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("staff.manage"))
    return <p>Não tens permissão para gerir a equipa.</p>;
  const [{ roles, disciplines }, staff] = await Promise.all([
    rolesAndDisciplines(),
    listStaff(),
  ]);
  // Sugerir uma cor que ainda ninguém usa.
  const used = new Set(staff.filter((s) => s.isActive).map((s) => s.color));
  const color = STAFF_COLORS.find((c) => !used.has(c)) ?? STAFF_COLORS[0];

  return (
    <section className="flex flex-col gap-4">
      <Link
        href="/definicoes/equipa"
        className="text-sm font-semibold underline"
      >
        ← Equipa
      </Link>
      <h2 className="text-xl font-semibold">Adicionar pessoa</h2>
      <StaffForm
        initial={{
          fullName: "",
          displayName: "",
          email: "",
          roleId: "clinician",
          color,
          disciplines: [],
          isActive: true,
          hasAgenda: true,
          onlineBooking: true,
          agendaSort: "",
          professionalId: "",
        }}
        roles={roles}
        disciplines={disciplines}
      />
    </section>
  );
}

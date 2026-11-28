import type { Metadata } from "next";
import { DiscountsManager } from "@/components/settings/DiscountsManager";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { listDiscounts, rolesAndDisciplines } from "@/lib/settings/queries";

export const metadata: Metadata = { title: "Descontos" };
export const instant = false;

export default async function DiscountsPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  if (!(await getMyPermissions()).has("catalog.manage"))
    return <p>Não tens permissão para gerir os descontos.</p>;
  const [rows, { disciplines }] = await Promise.all([
    listDiscounts(),
    rolesAndDisciplines(),
  ]);
  return (
    <DiscountsManager
      rows={rows}
      disciplines={disciplines.map((d) => ({ id: d.id, name: d.name }))}
    />
  );
}

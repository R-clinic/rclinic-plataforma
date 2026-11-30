import type { Metadata } from "next";
import { PacksManager } from "@/components/settings/PacksManager";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { listPackTypes } from "@/lib/billing/queries";
import { listServices } from "@/lib/settings/queries";

export const metadata: Metadata = { title: "Packs" };
export const instant = false;

export default async function PacksPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  if (!(await getMyPermissions()).has("catalog.manage"))
    return <p>Não tens permissão para gerir os packs.</p>;
  const [packs, services] = await Promise.all([
    listPackTypes(),
    listServices(),
  ]);
  return (
    <PacksManager
      packs={packs}
      services={services
        .filter((s) => s.isActive)
        .map((s) => ({ id: s.id, name: s.name, discipline: s.discipline }))}
    />
  );
}

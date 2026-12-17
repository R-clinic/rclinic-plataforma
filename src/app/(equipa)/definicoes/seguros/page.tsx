import type { Metadata } from "next";
import { InsurersEditor } from "@/components/settings/InsurersEditor";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { listInsurers } from "@/lib/insurance/queries";

export const metadata: Metadata = { title: "Seguros e subsistemas" };
export const instant = false;

export default async function InsurersPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("catalog.manage"))
    return <p>Não tens permissão para gerir os seguros.</p>;
  return (
    <section aria-labelledby="insurers-title" className="flex flex-col gap-4">
      <h2 id="insurers-title" className="text-xl font-semibold">
        Seguros e subsistemas
      </h2>
      <InsurersEditor insurers={await listInsurers()} />
    </section>
  );
}

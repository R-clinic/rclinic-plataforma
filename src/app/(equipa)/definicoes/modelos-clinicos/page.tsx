import type { Metadata } from "next";
import { ClinicalTemplatesEditor } from "@/components/settings/ClinicalTemplatesEditor";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { loadTemplates } from "@/lib/clinical/queries";
import { rolesAndDisciplines } from "@/lib/settings/queries";

export const metadata: Metadata = { title: "Modelos da ficha clínica" };
export const instant = false;

export default async function ClinicalTemplatesPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("catalog.manage") || !perms.has("clinical.access"))
    return (
      <p>
        Os modelos da ficha clínica são geridos por quem tem acesso às fichas
        clínicas e ao catálogo.
      </p>
    );
  const [templates, { disciplines }] = await Promise.all([
    loadTemplates(true),
    rolesAndDisciplines(),
  ]);
  return (
    <ClinicalTemplatesEditor
      templates={templates}
      disciplines={disciplines.map((d) => ({ id: d.id, name: d.name }))}
    />
  );
}

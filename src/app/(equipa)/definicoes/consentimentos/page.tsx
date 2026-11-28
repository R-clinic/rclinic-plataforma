import type { Metadata } from "next";
import { ConsentTemplatesEditor } from "@/components/settings/ConsentTemplatesEditor";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Textos de consentimento" };
export const instant = false;

export default async function ConsentTemplatesPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  if (!(await getMyPermissions()).has("catalog.manage"))
    return <p>Não tens permissão para gerir os textos de consentimento.</p>;
  const supabase = await createClient();
  const { data } = await supabase
    .from("consent_templates")
    .select("id, name, body, version, is_active")
    .order("is_active", { ascending: false })
    .order("name");
  return (
    <ConsentTemplatesEditor
      rows={(data ?? []).map((t) => ({
        id: t.id,
        name: t.name,
        body: t.body,
        version: t.version,
        isActive: t.is_active,
      }))}
    />
  );
}

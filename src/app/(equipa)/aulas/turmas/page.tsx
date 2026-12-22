import type { Metadata } from "next";
import { TemplatesManager } from "@/components/pilates/TemplatesManager";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { loadTemplateOptions, loadTemplates } from "@/lib/pilates/queries";
import { dateKeyOf } from "@/lib/time/lisbon";
import { readSlotPreset } from "@/lib/pilates/slot";

export const metadata: Metadata = { title: "Pilates — turmas" };
export const instant = false;

export default async function PilatesTemplatesPage({
  searchParams,
}: PageProps<"/aulas/turmas">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("pilates.manage"))
    return <p>Não tens permissão para gerir as turmas.</p>;
  const today = dateKeyOf(new Date());
  const sp = await searchParams;
  const preset = sp.nova === "1" ? readSlotPreset(sp) : null;
  const [templates, options] = await Promise.all([
    loadTemplates(today),
    loadTemplateOptions(),
  ]);
  return (
    <TemplatesManager
      templates={templates}
      options={options}
      today={today}
      canCreateClient={perms.has("clients.manage")}
      preset={preset}
    />
  );
}

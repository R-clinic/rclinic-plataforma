import { redirect } from "next/navigation";
import { SETTINGS_SECTIONS } from "@/lib/settings/sections";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";

export const instant = false;

/** Abre a primeira secção que a pessoa pode ver. */
export default async function SettingsPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  const first = SETTINGS_SECTIONS.find((s) => perms.has(s.perm));
  if (first) redirect(first.href);
  return null;
}

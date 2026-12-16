import type { Metadata } from "next";
import { SETTINGS_AREAS } from "@/lib/settings/sections";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { SettingsIndex } from "@/components/settings/SettingsIndex";

export const metadata: Metadata = { title: "Definições" };
export const instant = false;

/** Início das definições: lista compacta por assuntos, com pesquisa. */
export default async function SettingsPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  // Só o que a pessoa pode abrir (e o que ainda vem, nas áreas que já usa).
  const areas = SETTINGS_AREAS.map((a) => ({
    ...a,
    items: a.items.filter((i) => !i.perm || perms.has(i.perm)),
  })).filter((a) => a.items.some((i) => i.href));
  return <SettingsIndex areas={areas} />;
}

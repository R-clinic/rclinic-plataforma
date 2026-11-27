import type { ReactNode } from "react";
import { SettingsNav } from "@/components/settings/SettingsNav";
import { getMyPermissions } from "@/lib/auth/permissions";

export default async function SettingsLayout({
  children,
}: {
  children: ReactNode;
}) {
  const perms = await getMyPermissions();
  const allowed =
    perms.has("staff.manage") ||
    perms.has("catalog.manage") ||
    perms.has("hr.manage") ||
    perms.has("site.manage") ||
    perms.has("pilates.manage");
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 px-4 py-6 sm:px-6">
      <h1 className="text-2xl font-semibold">Definições</h1>
      {allowed ? (
        <>
          <SettingsNav permissions={[...perms]} />
          {children}
        </>
      ) : (
        <p>Não tens acesso às definições.</p>
      )}
    </main>
  );
}

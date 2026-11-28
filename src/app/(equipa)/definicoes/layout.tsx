import type { ReactNode } from "react";
import { SettingsNav } from "@/components/settings/SettingsNav";
import { getMyPermissions } from "@/lib/auth/permissions";
import { SETTINGS_PERMS } from "@/lib/settings/sections";

export default async function SettingsLayout({
  children,
}: {
  children: ReactNode;
}) {
  const perms = await getMyPermissions();
  const allowed = SETTINGS_PERMS.some((p) => perms.has(p));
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

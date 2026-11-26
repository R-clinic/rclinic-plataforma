import type { ReactNode } from "react";
import { RhTabs } from "@/components/hr/RhTabs";
import { getMyPermissions } from "@/lib/auth/permissions";

export default async function RhLayout({ children }: { children: ReactNode }) {
  const perms = await getMyPermissions();
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 py-6 sm:px-6">
      <h1 className="text-2xl font-semibold">RH</h1>
      {perms.has("hr.manage") ? (
        <>
          <RhTabs />
          {children}
        </>
      ) : (
        <p>Não tens acesso ao RH.</p>
      )}
    </main>
  );
}

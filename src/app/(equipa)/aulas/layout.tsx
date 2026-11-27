import type { ReactNode } from "react";
import { PilatesTabs } from "@/components/pilates/PilatesTabs";
import { getMyPermissions } from "@/lib/auth/permissions";

export default async function PilatesLayout({
  children,
}: {
  children: ReactNode;
}) {
  const perms = await getMyPermissions();
  const allowed = [
    "pilates.attendance",
    "pilates.manage",
    "payments.manage",
  ].some((p) => perms.has(p));
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 py-6 sm:px-6">
      <h1 className="text-2xl font-semibold">Pilates</h1>
      {allowed ? (
        <>
          <PilatesTabs permissions={[...perms]} />
          {children}
        </>
      ) : (
        <p>Não tens acesso ao Pilates.</p>
      )}
    </main>
  );
}

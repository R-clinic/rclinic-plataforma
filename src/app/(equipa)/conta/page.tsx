import type { Metadata } from "next";
import Link from "next/link";
import { PushToggle } from "@/components/push/PushToggle";
import { getStaffSession } from "@/lib/auth/staff";
import { vapidPublicKey } from "@/lib/messages/providers";

export const metadata: Metadata = { title: "A minha conta" };
export const instant = false;

/** Página pessoal de cada pessoa da equipa: notificações neste aparelho. */
export default async function MyAccountPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-6">
      <h1 className="text-2xl font-semibold">A minha conta</h1>
      <p className="text-muted">
        {session.staff.displayName} ·{" "}
        <Link href="/ponto/meu" className="font-semibold underline">
          O meu ponto, PIN e férias
        </Link>
      </p>
      <PushToggle vapidKey={vapidPublicKey()} audience="staff" />
    </main>
  );
}

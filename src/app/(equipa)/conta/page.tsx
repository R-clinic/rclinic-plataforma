import type { Metadata } from "next";
import Link from "next/link";
import { CalendarFeedCard } from "@/components/agenda/CalendarFeedCard";
import { PushToggle } from "@/components/push/PushToggle";
import { getStaffSession } from "@/lib/auth/staff";
import { vapidPublicKey } from "@/lib/messages/providers";
import { createClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/supabase/env";
import { formatDateTime } from "@/lib/time/format";

export const metadata: Metadata = { title: "A minha conta" };
export const instant = false;

/** Página pessoal de cada pessoa da equipa: notificações neste aparelho e agenda no calendário. */
export default async function MyAccountPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const db = await createClient();
  const { data } = await db.rpc("calendar_feed_status");
  const feed = (data ?? {}) as { token?: string; last_used_at?: string | null };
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
      <CalendarFeedCard
        initial={{
          token: feed.token ?? null,
          lastUsedAt: feed.last_used_at ?? null,
        }}
        baseUrl={siteUrl()}
        lastUsedLabel={
          feed.last_used_at ? formatDateTime(feed.last_used_at) : null
        }
      />
    </main>
  );
}

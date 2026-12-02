import type { Metadata } from "next";
import { CampaignsManager } from "@/components/messages/CampaignsManager";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { providersFromEnv } from "@/lib/messages/providers";
import { createClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Campanhas" };
export const instant = false;

export default async function CampaignsPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  if (!(await getMyPermissions()).has("messages.manage"))
    return <p>Não tens permissão para gerir campanhas.</p>;
  const supabase = await createClient();
  const { data } = await supabase
    .from("campaigns")
    .select(
      "id, name, channel, subject, body, audience, months, status, recipients, sent_at, created_at",
    )
    .order("created_at", { ascending: false })
    .limit(50);
  const providers = providersFromEnv();
  return (
    <CampaignsManager
      rows={(data ?? []).map((c) => ({
        ...c,
        channel: c.channel === "sms" ? "sms" : "email",
      }))}
      appUrl={siteUrl()}
      testMode={{ sms: !providers.sms.live, email: !providers.email.live }}
    />
  );
}

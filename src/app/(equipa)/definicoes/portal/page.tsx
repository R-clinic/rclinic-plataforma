import type { Metadata } from "next";
import { PortalSettingsForm } from "@/components/settings/PortalSettingsForm";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Portal do cliente" };
export const instant = false;

export default async function PortalSettingsPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("catalog.manage"))
    return <p>Não tens permissão para mudar o portal.</p>;
  const supabase = await createClient();
  const { data: s } = await supabase
    .from("portal_settings")
    .select(
      "is_open, cancel_cutoff_hours, min_lead_minutes, max_days_ahead, max_future_bookings, no_show_block, no_show_months",
    )
    .single();
  if (!s) return <p>Não foi possível ler as regras do portal.</p>;
  return (
    <section aria-labelledby="portal-title" className="flex flex-col gap-4">
      <h2 id="portal-title" className="text-xl font-semibold">
        Portal do cliente (marcações online)
      </h2>
      <PortalSettingsForm
        initial={{
          isOpen: s.is_open,
          cancelCutoffHours: String(s.cancel_cutoff_hours),
          minLeadHours: String(Math.round(s.min_lead_minutes / 60)),
          maxDaysAhead: String(s.max_days_ahead),
          maxFutureBookings: String(s.max_future_bookings),
          noShowBlock: s.no_show_block === null ? "" : String(s.no_show_block),
          noShowMonths: String(s.no_show_months),
        }}
      />
    </section>
  );
}

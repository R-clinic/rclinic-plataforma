import type { Metadata } from "next";
import { PilatesSettingsForm } from "@/components/pilates/PilatesSettingsForm";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Regras do Pilates" };
export const instant = false;

export default async function PilatesSettingsPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  if (!(await getMyPermissions()).has("catalog.manage"))
    return <p>Não tens permissão para mudar o Pilates.</p>;
  const supabase = await createClient();
  const { data: s } = await supabase
    .from("pilates_settings")
    .select("*")
    .single();
  if (!s) return <p>Não foi possível ler as regras do Pilates.</p>;
  return (
    <section aria-labelledby="pil-title" className="flex flex-col gap-4">
      <h2 id="pil-title" className="text-xl font-semibold">
        Regras do Pilates
      </h2>
      <PilatesSettingsForm
        initial={{
          cancelNoticeHours: String(s.cancel_notice_hours),
          makeupValidMonths: String(s.makeup_valid_months),
          sessionOfferHours: String(
            Math.max(1, Math.round(s.waitlist_session_offer_minutes / 60)),
          ),
          spotOfferHours: String(s.waitlist_spot_offer_hours),
          weeksAhead: String(s.weeks_ahead),
          weeksPerMonth: String(s.weeks_per_month),
          monthlyDueDay: String(s.monthly_due_day),
        }}
      />
    </section>
  );
}

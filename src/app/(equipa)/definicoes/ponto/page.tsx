import type { Metadata } from "next";
import { HrSettingsForm } from "@/components/settings/HrSettingsForm";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Ponto e férias" };
export const instant = false;

export default async function HrSettingsPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("hr.manage"))
    return <p>Não tens permissão para mudar o ponto.</p>;
  const supabase = await createClient();
  const { data: s } = await supabase
    .from("hr_settings")
    .select(
      "require_location, clinic_lat, clinic_lng, radius_m, require_network, allowed_ips, annual_leave_days",
    )
    .single();
  if (!s) return <p>Não foi possível ler as definições.</p>;
  return (
    <section aria-labelledby="hr-title" className="flex flex-col gap-4">
      <h2 id="hr-title" className="text-xl font-semibold">
        Ponto e férias
      </h2>
      <HrSettingsForm
        initial={{
          requireLocation: s.require_location,
          lat: s.clinic_lat === null ? "" : String(s.clinic_lat),
          lng: s.clinic_lng === null ? "" : String(s.clinic_lng),
          radius: String(s.radius_m),
          requireNetwork: s.require_network,
          ips: s.allowed_ips.join("\n"),
          annualLeaveDays: String(s.annual_leave_days),
        }}
      />
    </section>
  );
}

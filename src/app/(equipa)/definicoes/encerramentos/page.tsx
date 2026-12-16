import type { Metadata } from "next";
import { ClosuresManager } from "@/components/settings/ClosuresManager";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { listClosures, loadAutoHolidays } from "@/lib/settings/queries";
import { dateKeyOf } from "@/lib/time/lisbon";

export const metadata: Metadata = { title: "Encerramentos" };
export const instant = false;

export default async function ClosuresPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("catalog.manage"))
    return <p>Não tens permissão para gerir os encerramentos.</p>;
  const today = dateKeyOf(new Date());
  return (
    <section aria-labelledby="clos-title" className="flex flex-col gap-4">
      <h2 id="clos-title" className="text-xl font-semibold">
        Dias em que a clínica fecha
      </h2>
      <ClosuresManager
        items={await listClosures(today)}
        today={today}
        autoHolidays={await loadAutoHolidays()}
      />
    </section>
  );
}

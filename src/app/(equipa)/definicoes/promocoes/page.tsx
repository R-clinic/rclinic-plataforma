import type { Metadata } from "next";
import { PromotionsManager } from "@/components/settings/PromotionsManager";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { dateKeyOf } from "@/lib/time/lisbon";

export const metadata: Metadata = { title: "Promoções e novidades" };
export const instant = false;

export default async function PromotionsPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  if (!(await getMyPermissions()).has("site.manage"))
    return <p>Não tens permissão para mudar o site.</p>;
  const supabase = await createClient();
  const { data: promos } = await supabase
    .from("site_promotions")
    .select("id, title, body, starts_on, ends_on, is_active")
    .order("starts_on", { ascending: false })
    .limit(50);

  return (
    <section aria-labelledby="promos-title" className="flex flex-col gap-4">
      <h2 id="promos-title" className="text-xl font-semibold">
        Promoções e novidades
      </h2>
      <p className="text-muted text-sm">
        Aparecem na página inicial do site só entre as datas escolhidas (no
        máximo 6 ao mesmo tempo). Publicidade em saúde: só informação verdadeira
        e verificável — sem promessas de resultados.
      </p>
      <PromotionsManager
        today={dateKeyOf(new Date())}
        promos={(promos ?? []).map((p) => ({
          id: p.id,
          title: p.title,
          body: p.body ?? "",
          startsOn: p.starts_on,
          endsOn: p.ends_on ?? "",
          isActive: p.is_active,
        }))}
      />
    </section>
  );
}

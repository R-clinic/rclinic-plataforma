import type { Metadata } from "next";
import { SiteInfoForm } from "@/components/settings/SiteInfoForm";
import { PromotionsManager } from "@/components/settings/PromotionsManager";
import { SiteTeamEditor } from "@/components/settings/SiteTeamEditor";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { formatPhonePt } from "@/lib/site/format";
import { dateKeyOf } from "@/lib/time/lisbon";
import { hostsFrom } from "@/lib/site/hosts";
import { clean } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Site da clínica" };
export const instant = false;

export default async function SiteSettingsPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("site.manage"))
    return <p>Não tens permissão para mudar o site.</p>;
  const supabase = await createClient();
  const [{ data: s }, { data: promos }, { data: staff }] = await Promise.all([
    supabase.from("site_settings").select("*").single(),
    supabase
      .from("site_promotions")
      .select("id, title, body, starts_on, ends_on, is_active")
      .order("starts_on", { ascending: false })
      .limit(50),
    supabase
      .from("staff_members")
      .select("id, full_name, show_on_site, site_title")
      .eq("is_active", true)
      .order("full_name"),
  ]);
  if (!s) return <p>Não foi possível ler os dados do site.</p>;
  const hosts = hostsFrom(clean(process.env.NEXT_PUBLIC_SITE_URL));
  // Sem domínio próprio (local, pré-visualização) o site está na raiz do mesmo endereço.
  const site = hosts ? `https://${hosts.site[0]}` : "/";

  return (
    <div className="flex flex-col gap-10">
      <section
        aria-labelledby="site-info-title"
        className="flex flex-col gap-4"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="site-info-title" className="text-xl font-semibold">
            Dados da clínica no site
          </h2>
          {site && (
            <a
              href={site}
              target="_blank"
              rel="noreferrer"
              className="text-sm font-semibold underline"
            >
              Abrir o site
            </a>
          )}
        </div>
        <p className="text-muted text-sm">
          O site só mostra o que estiver preenchido. Nada de dados de clientes
          aqui.
        </p>
        <SiteInfoForm
          initial={{
            address: s.address ?? "",
            postalCode: s.postal_code ?? "",
            city: s.city,
            phone: formatPhonePt(s.phone_e164) ?? "",
            email: s.email ?? "",
            openingHours: s.opening_hours ?? "",
            mapsUrl: s.maps_url ?? "",
            companyName: s.company_name ?? "",
            nif: s.nif ?? "",
            ersNumber: s.ers_number ?? "",
            pilatesInfo: s.pilates_info ?? "",
          }}
        />
      </section>

      <section
        id="promocoes"
        aria-labelledby="promos-title"
        className="flex scroll-mt-4 flex-col gap-4"
      >
        <h2 id="promos-title" className="text-xl font-semibold">
          Promoções e novidades
        </h2>
        <p className="text-muted text-sm">
          Aparecem na página inicial só entre as datas escolhidas (no máximo 6
          ao mesmo tempo). Publicidade em saúde: só informação verdadeira e
          verificável — sem promessas de resultados.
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

      <section
        aria-labelledby="team-site-title"
        className="flex flex-col gap-4"
      >
        <h2 id="team-site-title" className="text-xl font-semibold">
          Equipa no site
        </h2>
        <p className="text-muted text-sm">
          Escolhe quem aparece na secção “A equipa” e a função mostrada. Pede
          autorização a cada pessoa antes de a mostrar.
        </p>
        <SiteTeamEditor
          staff={(staff ?? []).map((m) => ({
            id: m.id,
            name: m.full_name,
            show: m.show_on_site,
            title: m.site_title ?? "",
          }))}
        />
      </section>
    </div>
  );
}

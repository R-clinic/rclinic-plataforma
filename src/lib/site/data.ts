import "server-only";
import { createClient } from "@/lib/supabase/server";

export type SiteInfo = {
  address: string | null;
  postalCode: string | null;
  city: string;
  phone: string | null;
  email: string | null;
  openingHours: string | null;
  mapsUrl: string | null;
  companyName: string | null;
  nif: string | null;
  ersNumber: string | null;
  pilatesInfo: string | null;
};

/** Tudo o que o site público mostra (só funções públicas; nunca tabelas). */
export async function loadSite() {
  const supabase = await createClient();
  const [info, promos, team, disciplines] = await Promise.all([
    supabase.rpc("site_info"),
    supabase.rpc("site_current_promotions"),
    supabase.rpc("site_team"),
    supabase.rpc("site_disciplines"),
  ]);
  const i = info.data?.[0];
  const site: SiteInfo = {
    address: i?.address ?? null,
    postalCode: i?.postal_code ?? null,
    city: i?.city ?? "Vagos",
    phone: i?.phone_e164 ?? null,
    email: i?.email ?? null,
    openingHours: i?.opening_hours ?? null,
    mapsUrl: i?.maps_url ?? null,
    companyName: i?.company_name ?? null,
    nif: i?.nif ?? null,
    ersNumber: i?.ers_number ?? null,
    pilatesInfo: i?.pilates_info ?? null,
  };
  return {
    site,
    promotions: (promos.data ?? []).map((p) => ({
      id: p.id,
      title: p.title,
      body: p.body,
      endsOn: p.ends_on,
    })),
    team: (team.data ?? []).map((t) => ({
      name: t.name,
      title: t.title,
      specialties: t.specialties ?? [],
    })),
    disciplines: disciplines.data ?? [],
  };
}

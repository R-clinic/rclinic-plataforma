import type { MetadataRoute } from "next";
import { INDEXABLE_PATHS, publicSiteUrl } from "@/lib/site/hosts";
import { loadSite } from "@/lib/site/data";
import { specialtyPath } from "@/lib/site/format";

/** Mapa do site para os motores de busca (só as páginas públicas da clínica). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site = publicSiteUrl(process.env.NEXT_PUBLIC_SITE_URL?.trim());
  const { disciplines } = await loadSite();
  const specialties = disciplines
    .filter((d) => d.slug && d.slug !== "pilates")
    .map((d) => specialtyPath(d.slug!));
  return [...INDEXABLE_PATHS, ...specialties].map((p) => ({
    url: `${site}${p === "/" ? "" : p}`,
    changeFrequency: "monthly",
    priority: p === "/" ? 1 : 0.6,
  }));
}

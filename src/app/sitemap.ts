import type { MetadataRoute } from "next";
import { INDEXABLE_PATHS, publicSiteUrl } from "@/lib/site/hosts";
import { loadSite } from "@/lib/site/data";
import { specialtyPath } from "@/lib/site/format";
import { articlePath } from "@/lib/site/articles";

/** Mapa do site para os motores de busca (só as páginas públicas da clínica). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site = publicSiteUrl(process.env.NEXT_PUBLIC_SITE_URL?.trim());
  const { disciplines, articles } = await loadSite();
  const specialties = disciplines
    .filter((d) => d.slug && d.slug !== "pilates")
    .map((d) => specialtyPath(d.slug!));
  const posts = articles.map((a) => articlePath(a.slug));
  return [...INDEXABLE_PATHS, ...specialties, ...posts].map((p) => ({
    url: `${site}${p === "/" ? "" : p}`,
    changeFrequency: "monthly",
    priority: p === "/" ? 1 : 0.6,
  }));
}

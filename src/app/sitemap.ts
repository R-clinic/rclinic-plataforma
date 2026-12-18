import type { MetadataRoute } from "next";
import { INDEXABLE_PATHS, publicSiteUrl } from "@/lib/site/hosts";

/** Mapa do site para os motores de busca (só as páginas públicas da clínica). */
export default function sitemap(): MetadataRoute.Sitemap {
  const site = publicSiteUrl(process.env.NEXT_PUBLIC_SITE_URL?.trim());
  return INDEXABLE_PATHS.map((p) => ({
    url: `${site}${p === "/" ? "" : p}`,
    changeFrequency: "monthly",
    priority: p === "/" ? 1 : 0.6,
  }));
}

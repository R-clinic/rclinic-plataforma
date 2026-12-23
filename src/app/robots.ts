import type { MetadataRoute } from "next";
import { PHOTO_PREFIX } from "@/lib/site/photos";
import {
  INDEXABLE_PATHS,
  publicSiteUrl,
  SPECIALTY_PREFIX,
} from "@/lib/site/hosts";

/** Os motores de busca só veem as páginas do site; a plataforma (agenda, área de cliente) não. */
export default function robots(): MetadataRoute.Robots {
  const site = publicSiteUrl(process.env.NEXT_PUBLIC_SITE_URL?.trim());
  return {
    rules: {
      userAgent: "*",
      allow: [
        ...INDEXABLE_PATHS.map((p) => (p === "/" ? "/$" : p)),
        SPECIALTY_PREFIX,
        "/brand/",
        PHOTO_PREFIX,
      ],
      disallow: "/",
    },
    sitemap: `${site}/sitemap.xml`,
  };
}

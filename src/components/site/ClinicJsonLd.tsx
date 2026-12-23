import type { SiteData } from "@/lib/site/data";
import { clinicJsonLd, jsonLdText } from "@/lib/site/seo";

/** Morada, telefone e especialidades em formato que o Google lê (schema.org). */
export function ClinicJsonLd({ data }: { data: SiteData }) {
  return (
    <script
      type="application/ld+json"
      // O texto é JSON com «<» escapado (jsonLdText): não pode fechar a etiqueta.
      dangerouslySetInnerHTML={{
        __html: jsonLdText(
          clinicJsonLd({
            site: data.site,
            disciplines: data.disciplines,
            photos: data.photos,
          }),
        ),
      }}
    />
  );
}

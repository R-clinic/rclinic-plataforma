import { photoUrl } from "./photos";
import type { Metadata } from "next";
import { clean } from "@/lib/supabase/env";
import { publicSiteUrl } from "./hosts";
import { specialtyPath } from "./format";

/** Imagem que aparece ao partilhar um link do site (WhatsApp, Facebook…): 1200 × 630. */
export const SHARE_IMAGE = "/brand/partilha.png";

function siteBase(): string {
  return publicSiteUrl(clean(process.env.NEXT_PUBLIC_SITE_URL));
}

/**
 * Título, descrição, endereço oficial (canonical) e pré-visualização ao partilhar
 * de uma página do site.
 */
export function pageMetadata(p: {
  title: string;
  description: string;
  path: string;
}): Metadata {
  const base = siteBase();
  const url = `${base}${p.path === "/" ? "" : p.path}`;
  return {
    title: { absolute: p.title },
    description: p.description,
    metadataBase: new URL(base),
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      locale: "pt_PT",
      siteName: "Rclinic",
      url,
      title: p.title,
      description: p.description,
      images: [
        {
          url: SHARE_IMAGE,
          width: 1200,
          height: 630,
          alt: "Rclinic — Fisioterapia e Pilates em Vagos",
        },
      ],
    },
    twitter: { card: "summary_large_image" },
  };
}

/** Especialidades com o nome que o Google conhece (schema.org/MedicalSpecialty). */
const SCHEMA_SPECIALTY: Record<string, string> = {
  physio: "Physiotherapy",
  speech: "SpeechPathology",
  nutrition: "DietNutrition",
};

export type JsonLdInput = {
  site: {
    address: string | null;
    postalCode: string | null;
    city: string;
    phone: string | null;
    email: string | null;
    mapsUrl: string | null;
  };
  disciplines: { id: string; name: string; slug: string | null }[];
  /** Fotografias do espaço (as da página inicial entram como imagens da clínica). */
  photos?: { id: string; slug: string | null }[];
};

/**
 * Dados da clínica para os motores de busca (morada, telefone, especialidades), no
 * formato schema.org. Só o que estiver preenchido em Definições → Site.
 */
export function clinicJsonLd(
  d: JsonLdInput,
  base: string = siteBase(),
): Record<string, unknown> {
  const s = d.site;
  const out: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "MedicalClinic",
    "@id": `${base}/#clinica`,
    name: "Rclinic",
    url: `${base}/`,
    logo: `${base}/brand/logo-vertical.svg`,
    image: [
      ...(d.photos ?? [])
        .filter((p) => !p.slug)
        .slice(0, 3)
        .map((p) => `${base}${photoUrl(p.id)}`),
      `${base}${SHARE_IMAGE}`,
    ],
  };
  if (s.phone) out.telephone = s.phone;
  if (s.email) out.email = s.email;
  out.address = {
    "@type": "PostalAddress",
    ...(s.address ? { streetAddress: s.address } : {}),
    ...(s.postalCode ? { postalCode: s.postalCode } : {}),
    addressLocality: s.city,
    addressCountry: "PT",
  };
  if (s.mapsUrl) out.hasMap = s.mapsUrl;
  const specialties = d.disciplines
    .map((x) => SCHEMA_SPECIALTY[x.id])
    .filter(Boolean);
  if (specialties.length) out.medicalSpecialty = specialties;
  const pages = d.disciplines.filter((x) => x.slug);
  if (pages.length)
    out.department = pages.map((x) => ({
      "@type": "MedicalClinic",
      name: `Rclinic — ${x.name}`,
      url: `${base}${specialtyPath(x.slug!)}`,
    }));
  return out;
}

/** JSON dentro de <script>: «<» escapado para nunca fechar a etiqueta. */
export function jsonLdText(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

/** Perguntas frequentes no formato schema.org (FAQPage). null sem perguntas. */
export function faqJsonLd(
  faqs: { question: string; answer: string }[],
): Record<string, unknown> | null {
  if (!faqs.length) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.question,
      acceptedAnswer: { "@type": "Answer", text: f.answer },
    })),
  };
}

import type { SiteClosure } from "./closures";
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import type { SiteClass } from "./pilates-classes";

/** Etiqueta da cache do site: limpa-se ao guardar em Definições → Site (e na equipa). */
export const SITE_CACHE_TAG = "site";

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

/**
 * Tudo o que o site público mostra (só funções públicas; nunca tabelas).
 * Fica em cache: atualiza ao guardar em Definições → Site e, no máximo, de hora a hora
 * (as promoções mudam de dia à meia-noite).
 */
export type SiteData = {
  site: SiteInfo;
  promotions: {
    id: string;
    title: string;
    body: string | null;
    endsOn: string | null;
  }[];
  team: {
    name: string;
    title: string | null;
    specialties: string[];
    /** Fotografia da pessoa (se houver e estiver autorizada). */
    photoId: string | null;
    /** Apresentação curta (Definições → Site). */
    bio: string | null;
    /** Só para quem se marca online: «Marcar com …» abre a marcação já com a pessoa. */
    bookingStaff: string | null;
  }[];
  disciplines: {
    id: string;
    name: string;
    short_label: string;
    description: string | null;
    /** Endereço da página (/especialidades/<slug>); o Pilates usa /pilates. */
    slug: string | null;
    /** «Em que podemos ajudar». */
    for_whom: string | null;
    /** «Como trabalhamos». */
    approach: string | null;
  }[];
  /** «O que nos distingue» (Definições → Site). */
  highlights: { id: string; title: string; body: string }[];
  /** Fotografias do espaço; slug = página da especialidade (null = página inicial). */
  photos: SitePhoto[];
  /** Perguntas frequentes; slug = página da especialidade (null = página inicial). */
  faqs: { id: string; question: string; answer: string; slug: string | null }[];
  /** Turmas de Pilates (dia, hora, lugares livres). */
  pilatesClasses: SiteClass[];
  /** Seguros e subsistemas marcados para o site (sem convenção: reembolso). */
  insurers: { name: string; kind: string }[];
  /** Dias fechados dos próximos 21 dias (aviso no topo). */
  closures: SiteClosure[];
  /** «Conselhos e novidades» já publicados (mais recentes primeiro). */
  articles: SiteArticle[];
  /** Secção «O que dizem de nós» ligada (Definições → Site); as avaliações leem-se à parte. */
  googleReviews: boolean;
};

export type SiteArticle = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  body: string;
  publishedOn: string;
  /** Especialidade do artigo (página dela) ou null = geral. */
  disciplineSlug: string | null;
  disciplineName: string | null;
};

export type SitePhoto = {
  id: string;
  slug: string | null;
  alt: string;
  width: number;
  height: number;
};

export async function loadSite(): Promise<SiteData> {
  "use cache";
  cacheLife("hours");
  cacheTag(SITE_CACHE_TAG);
  if (!isSupabaseConfigured()) {
    // Sem Supabase (ex.: verificação do código no GitHub): site sem dados.
    return emptySite();
  }
  const supabase = createPublicClient();
  const [
    info,
    promos,
    team,
    disciplines,
    reviews,
    highlights,
    photos,
    faqs,
    classes,
    insurers,
    closures,
    articles,
  ] = await Promise.all([
    supabase.rpc("site_info"),
    supabase.rpc("site_current_promotions"),
    supabase.rpc("site_team"),
    supabase.rpc("site_disciplines"),
    supabase.rpc("site_google_reviews"),
    supabase.rpc("site_highlights"),
    supabase.rpc("site_photos"),
    supabase.rpc("site_faqs"),
    supabase.rpc("site_pilates_classes"),
    supabase.rpc("site_insurers"),
    supabase.rpc("site_closures"),
    supabase.rpc("site_articles"),
  ]);
  // Falha da base de dados: erro (mantém-se a versão anterior) em vez de guardar um site vazio.
  const failed = [
    info,
    promos,
    team,
    disciplines,
    reviews,
    highlights,
    photos,
    faqs,
    classes,
    insurers,
    closures,
    articles,
  ].find((r) => r.error);
  if (failed?.error)
    throw new Error(
      `Erro ao ler o site: ${failed.error.code ?? ""} ${failed.error.message ?? ""}`,
    );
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
      photoId: t.photo_id ?? null,
      bio: t.bio ?? null,
      bookingStaff: t.booking_staff ?? null,
    })),
    disciplines: disciplines.data ?? [],
    highlights: highlights.data ?? [],
    photos: photos.data ?? [],
    faqs: faqs.data ?? [],
    pilatesClasses: (classes.data ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      weekday: c.weekday,
      startTime: c.start_time,
      durationMin: c.duration_min,
      capacity: c.capacity,
      freeSpots: c.free_spots,
      instructor: c.instructor,
      startsOn: c.starts_on,
    })),
    insurers: insurers.data ?? [],
    closures: closures.data ?? [],
    articles: (articles.data ?? []).map((a) => ({
      id: a.id,
      slug: a.slug,
      title: a.title,
      summary: a.summary,
      body: a.body,
      publishedOn: a.published_on,
      disciplineSlug: a.discipline_slug ?? null,
      disciplineName: a.discipline_name ?? null,
    })),
    googleReviews: typeof reviews.data === "string" && reviews.data !== "",
  };
}

function emptySite(): SiteData {
  return {
    site: {
      address: null,
      postalCode: null,
      city: "Vagos",
      phone: null,
      email: null,
      openingHours: null,
      mapsUrl: null,
      companyName: null,
      nif: null,
      ersNumber: null,
      pilatesInfo: null,
    },
    promotions: [],
    team: [],
    disciplines: [],
    highlights: [],
    photos: [],
    faqs: [],
    pilatesClasses: [],
    insurers: [],
    closures: [],
    articles: [],
    googleReviews: false,
  };
}

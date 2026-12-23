import { ArticlesSection } from "@/components/site/SiteArticles";
import { CallbackCard } from "@/components/site/CallbackForm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import {
  appLink,
  Section,
  SiteFooter,
  SiteHeader,
} from "@/components/site/SiteChrome";
import { ClinicJsonLd } from "@/components/site/ClinicJsonLd";
import { NextSlot } from "@/components/site/NextSlot";
import { Suspense } from "react";
import { PhotoGallery, ProfessionalCards } from "@/components/site/SitePhotos";
import { loadSite, type SiteData } from "@/lib/site/data";
import {
  bookingPath,
  DISCIPLINE_TEXT,
  formatPhonePt,
  paragraphs,
  specialtyPath,
  SPECIALTY_SLUG,
} from "@/lib/site/format";
import { FaqSection } from "@/components/site/SiteExtras";
import { pageMetadata } from "@/lib/site/seo";

export const instant = false;

async function find(slug: string): Promise<{
  data: SiteData;
  discipline: SiteData["disciplines"][number] | null;
}> {
  const data = await loadSite();
  const discipline = SPECIALTY_SLUG.test(slug)
    ? (data.disciplines.find((d) => d.slug === slug) ?? null)
    : null;
  return { data, discipline };
}

export async function generateMetadata({
  params,
}: PageProps<"/especialidades/[slug]">): Promise<Metadata> {
  await connection();
  const { slug } = await params;
  const { discipline: d, data } = await find(slug);
  if (!d) return { title: "Página não encontrada" };
  return pageMetadata({
    title: `${d.name} em ${data.site.city} — Rclinic`,
    description:
      d.description ??
      DISCIPLINE_TEXT[d.id] ??
      `${d.name} na Rclinic, em ${data.site.city}. Marcações online.`,
    path: specialtyPath(slug),
  });
}

/** Página de uma especialidade: o que é, em que podemos ajudar, como trabalhamos, quem. */
export default async function SpecialtyPage({
  params,
}: PageProps<"/especialidades/[slug]">) {
  await connection();
  const { slug } = await params;
  if (slug === "pilates") redirect("/pilates");
  const { data, discipline: d } = await find(slug);
  if (!d) notFound();
  const { site, team, disciplines, photos } = data;
  const ownPhotos = photos.filter((p) => p.slug === d.slug);
  const phone = formatPhonePt(site.phone);
  const intro = d.description ?? DISCIPLINE_TEXT[d.id] ?? null;
  const approach = paragraphs(d.approach);
  const people = team.filter((t) => t.specialties.includes(d.name));
  const others = disciplines.filter((o) => o.id !== d.id && o.slug);
  const ownFaqs = data.faqs.filter((f) => f.slug === slug);
  const faqTone: "white" | "grey" = people.length ? "grey" : "white";

  return (
    <div className="flex min-h-full flex-1 flex-col bg-white">
      <ClinicJsonLd data={data} />
      <SiteHeader current="especialidades" closures={data.closures} />
      <main className="flex flex-1 flex-col">
        <section className="w-full bg-[#f4f3ef]">
          <div className="mx-auto flex max-w-[1200px] flex-col gap-5 px-4 py-16 sm:px-6 sm:py-[72px]">
            <nav aria-label="Onde está" className="text-sm text-[#4a5b6b]">
              <Link href="/" className="font-semibold">
                Início
              </Link>{" "}
              ›{" "}
              <Link href="/#especialidades" className="font-semibold">
                Especialidades
              </Link>{" "}
              › <span aria-current="page">{d.name}</span>
            </nav>
            <p className="m-0 flex items-center gap-3 text-xs font-bold tracking-[0.18em] text-[#7a5a22] uppercase">
              <span aria-hidden="true" className="h-px w-7 bg-[#c89d56]" />
              Rclinic · {site.city}
            </p>
            <h1 className="text-brand m-0 text-4xl leading-tight font-bold sm:text-5xl">
              {d.name}
            </h1>
            {intro ? (
              <p className="m-0 max-w-[620px] text-xl leading-normal text-[#33475a]">
                {intro}
              </p>
            ) : null}
            <div className="mt-2 flex flex-wrap gap-3">
              <a
                href={appLink(bookingPath(slug))}
                data-testid="specialty-book"
                className="bg-brand inline-flex min-h-13 items-center rounded-[14px] px-6 text-[17px] font-bold text-white shadow-[0_10px_24px_rgba(8,48,80,0.22),inset_0_1px_0_rgba(255,255,255,0.12)]"
              >
                Marcar {d.name.toLowerCase()}
              </a>
              {phone ? (
                <a
                  href={`tel:${site.phone}`}
                  className="text-brand inline-flex min-h-13 items-center rounded-[14px] bg-white px-6 text-[17px] font-bold shadow-[inset_0_0_0_1px_#e6e2d9]"
                >
                  Ligar {phone}
                </a>
              ) : null}
            </div>
            <Suspense fallback={null}>
              <NextSlot slug={slug} href={appLink(bookingPath(slug))} />
            </Suspense>
          </div>
        </section>

        {d.for_whom || approach.length ? (
          <Section
            label={`${d.name}: em que podemos ajudar e como trabalhamos`}
          >
            <div className="grid grid-cols-1 gap-5 md:grid-cols-[1fr_1.4fr]">
              {d.for_whom ? (
                <div className="shadow-card flex flex-col gap-3 rounded-[22px] bg-white p-6 sm:p-8">
                  <h2 className="text-brand m-0 text-2xl font-bold">
                    Em que podemos ajudar
                  </h2>
                  <p className="m-0 text-base leading-relaxed whitespace-pre-line text-[#33475a]">
                    {d.for_whom}
                  </p>
                </div>
              ) : null}
              {approach.length ? (
                <div className="shadow-card flex flex-col gap-3 rounded-[22px] bg-white p-6 sm:p-8">
                  <h2 className="text-brand m-0 text-2xl font-bold">
                    Como trabalhamos
                  </h2>
                  {approach.map((p) => (
                    <p
                      key={p}
                      className="m-0 text-base leading-relaxed whitespace-pre-line text-[#33475a]"
                    >
                      {p}
                    </p>
                  ))}
                </div>
              ) : null}
            </div>
            <PhotoGallery photos={ownPhotos} />
          </Section>
        ) : ownPhotos.length ? (
          <Section label={`${d.name}: o espaço`}>
            <PhotoGallery photos={ownPhotos} />
          </Section>
        ) : null}

        {people.length ? (
          <Section tone="grey" label={`Quem faz ${d.name.toLowerCase()}`}>
            <h2 className="text-brand m-0 text-3xl font-bold">
              {people.length === 1
                ? "Quem o acompanha"
                : `A nossa equipa de ${d.name.toLowerCase()}`}
            </h2>
            <ProfessionalCards
              people={people}
              bookHref={(id) => appLink(bookingPath(slug, id))}
            />
          </Section>
        ) : null}

        <Section
          tone={people.length ? "white" : "grey"}
          label="Marcar uma consulta"
        >
          <div className="shadow-card flex flex-wrap items-center justify-between gap-5 rounded-[22px] bg-white p-6 sm:p-8">
            <div className="flex flex-col gap-1.5">
              <h2 className="text-brand m-0 text-2xl font-bold">
                Marcar uma consulta
              </h2>
              <p className="m-0 text-base text-[#4a5b6b]">
                Veja as horas livres e marque online
                {phone ? `, ou ligue para o ${phone}` : ""}.
              </p>
            </div>
            <a
              href={appLink(bookingPath(slug))}
              className="bg-brand inline-flex min-h-13 items-center rounded-[14px] px-6 text-[17px] font-bold text-white shadow-[0_10px_24px_rgba(8,48,80,0.22),inset_0_1px_0_rgba(255,255,255,0.12)]"
            >
              Marcar online
            </a>
          </div>
          <CallbackCard slug={slug} />
          {others.length ? (
            <nav
              aria-label="Outras especialidades"
              className="flex flex-wrap items-center gap-2 text-[15px]"
            >
              <span className="text-[#4a5b6b]">Outras especialidades:</span>
              {others.map((o) => (
                <Link
                  key={o.id}
                  href={specialtyPath(o.slug!)}
                  className="text-brand rounded-full bg-[#f1f4f8] px-3.5 py-1.5 font-semibold"
                >
                  {o.name}
                </Link>
              ))}
            </nav>
          ) : null}
        </Section>

        <FaqSection
          faqs={ownFaqs}
          tone={faqTone}
          title={`Perguntas sobre ${d.name.toLowerCase()}`}
        />
        <ArticlesSection
          articles={data.articles.filter((a) => a.disciplineSlug === slug)}
          tone={
            ownFaqs.length ? (faqTone === "grey" ? "white" : "grey") : faqTone
          }
          title={`Conselhos sobre ${d.name.toLowerCase()}`}
        />
      </main>
      <SiteFooter site={site} />
    </div>
  );
}

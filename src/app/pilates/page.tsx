import { ArticlesSection } from "@/components/site/SiteArticles";
import type { Metadata } from "next";
import {
  appLink,
  Section,
  SiteFooter,
  SiteHeader,
} from "@/components/site/SiteChrome";
import { FaqSection, PilatesSchedule } from "@/components/site/SiteExtras";
import { loadSite } from "@/lib/site/data";
import { formatPhonePt, paragraphs } from "@/lib/site/format";
import { pageMetadata } from "@/lib/site/seo";
import { ClinicJsonLd } from "@/components/site/ClinicJsonLd";
import { PhotoGallery } from "@/components/site/SitePhotos";

export const metadata: Metadata = pageMetadata({
  title: "Pilates em Vagos — Rclinic",
  description:
    "Aulas de Pilates em grupos pequenos, com horário fixo semanal, em Vagos.",
  path: "/pilates",
});

export default async function PilatesPage() {
  const data = await loadSite();
  const { site } = data;
  const phone = formatPhonePt(site.phone);
  const pilates = data.disciplines.find((d) => d.id === "pilates");
  const approach = paragraphs(pilates?.approach);
  const studio = data.photos.filter((p) => p.slug === "pilates");
  const scheduleTone =
    pilates?.for_whom || approach.length || studio.length ? "white" : "grey";
  const pilatesFaqs = data.faqs.filter((f) => f.slug === "pilates");
  const pilatesFaqTone: "white" | "grey" =
    scheduleTone === "white" ? "grey" : "white";
  return (
    <div className="flex min-h-full flex-1 flex-col bg-white">
      <ClinicJsonLd data={data} />
      <SiteHeader current="pilates" closures={data.closures} />
      <main className="flex flex-1 flex-col">
        <section className="w-full bg-[#f4f3ef]">
          <div className="mx-auto flex max-w-[1200px] flex-col gap-5 px-4 py-16 sm:px-6 sm:py-[72px]">
            <p className="m-0 flex items-center gap-3 text-xs font-bold tracking-[0.18em] text-[#7a5a22] uppercase">
              <span aria-hidden="true" className="h-px w-7 bg-[#c89d56]" />
              Rclinic · Vagos
            </p>
            <h1 className="text-brand m-0 text-4xl leading-tight font-bold sm:text-5xl">
              Pilates em grupos pequenos
            </h1>
            <p className="m-0 max-w-[560px] text-xl leading-normal text-[#33475a]">
              Aulas com horário fixo semanal, em dois estúdios próprios, com
              profissionais da clínica.
            </p>
            <div className="mt-2 flex flex-wrap gap-3">
              <a
                href={appLink("/cliente")}
                className="bg-brand inline-flex min-h-13 items-center rounded-[14px] px-6 text-[17px] font-bold text-white shadow-[0_10px_24px_rgba(8,48,80,0.22),inset_0_1px_0_rgba(255,255,255,0.12)]"
              >
                Marcar aula experimental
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
          </div>
        </section>

        <Section label="Como funciona">
          <h2 className="text-brand m-0 text-4xl font-bold">Como funciona</h2>
          <ul className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-5 p-0">
            {[
              [
                "1 ou 2 vezes por semana",
                "Escolhe o seu horário fixo e fica com o lugar garantido todas as semanas.",
              ],
              [
                "Grupos pequenos",
                "Turmas pequenas, para o professor acompanhar cada pessoa.",
              ],
              [
                "Faltou? Há reposição",
                "Avisando com mais de 24 horas, repõe a aula noutro horário até um mês depois.",
              ],
              [
                "Primeira aula grátis",
                "Experimente uma aula antes de se inscrever.",
              ],
            ].map(([t, d]) => (
              <li
                key={t}
                className="shadow-card flex flex-col gap-2 rounded-[22px] bg-white p-6"
              >
                <h3 className="text-brand m-0 text-[19px] font-bold">{t}</h3>
                <p className="m-0 text-[15px] leading-relaxed text-[#33475a]">
                  {d}
                </p>
              </li>
            ))}
          </ul>
        </Section>

        {pilates?.for_whom || approach.length ? (
          <Section tone="grey" label="Pilates: para quem e como trabalhamos">
            <div className="grid grid-cols-1 gap-5 md:grid-cols-[1fr_1.4fr]">
              {pilates?.for_whom ? (
                <div className="shadow-card flex flex-col gap-3 rounded-[22px] bg-white p-6 sm:p-8">
                  <h2 className="text-brand m-0 text-2xl font-bold">
                    Para quem
                  </h2>
                  <p className="m-0 text-base leading-relaxed whitespace-pre-line text-[#33475a]">
                    {pilates.for_whom}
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
            <PhotoGallery photos={studio} />
          </Section>
        ) : studio.length ? (
          <Section tone="grey" label="O estúdio de Pilates">
            <PhotoGallery photos={studio} />
          </Section>
        ) : null}

        <Section tone={scheduleTone} label="Horários e preços">
          <h2 className="text-brand m-0 text-4xl font-bold">
            Horários e preços
          </h2>
          <PilatesSchedule classes={data.pilatesClasses} />
          {site.pilatesInfo ? (
            <div className="shadow-card rounded-[22px] bg-white p-6 text-base leading-relaxed whitespace-pre-line text-[#33475a]">
              {site.pilatesInfo}
            </div>
          ) : !data.pilatesClasses.length ? (
            <p className="m-0 text-base text-[#4a5b6b]">
              Fale connosco para saber os horários das turmas e os preços
              {phone ? ` (${phone})` : ""}.
            </p>
          ) : null}
        </Section>

        <FaqSection faqs={pilatesFaqs} tone={pilatesFaqTone} />
        <ArticlesSection
          articles={data.articles.filter((a) => a.disciplineSlug === "pilates")}
          tone={
            pilatesFaqs.length
              ? pilatesFaqTone === "white"
                ? "grey"
                : "white"
              : pilatesFaqTone
          }
          title="Conselhos sobre Pilates"
        />
      </main>
      <SiteFooter site={site} />
    </div>
  );
}

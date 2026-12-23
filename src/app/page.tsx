import { ArticlesSection } from "@/components/site/SiteArticles";
import type { Metadata } from "next";
import {
  appLink,
  Section,
  SiteFooter,
  SiteHeader,
} from "@/components/site/SiteChrome";
import { GoogleReviews } from "@/components/site/GoogleReviews";
import { loadSite } from "@/lib/site/data";
import {
  HeroPhoto,
  PhotoGallery,
  TeamCards,
} from "@/components/site/SitePhotos";
import { FaqSection, InsurersSection } from "@/components/site/SiteExtras";
import { ClinicJsonLd } from "@/components/site/ClinicJsonLd";
import {
  DISCIPLINE_TEXT,
  formatPhonePt,
  promoUntil,
  specialtyPath,
} from "@/lib/site/format";
import { pageMetadata } from "@/lib/site/seo";

export const metadata: Metadata = pageMetadata({
  title: "Rclinic — Fisioterapia e Pilates em Vagos",
  description:
    "Clínica de fisioterapia em Vagos, com Pilates, terapia da fala, psicologia e nutrição. Marcações online.",
  path: "/",
});

const card = "flex flex-col gap-2.5 rounded-[22px] bg-white p-6 shadow-card";

export default async function HomePage() {
  const data = await loadSite();
  const {
    site,
    promotions,
    team,
    disciplines,
    highlights,
    googleReviews,
    photos,
    faqs,
    insurers,
  } = data;
  // Fotografias da página inicial (as das especialidades vão para as páginas delas).
  const homePhotos = photos.filter((p) => !p.slug);
  const [hero, ...gallery] = homePhotos;
  const phone = formatPhonePt(site.phone);
  // Secções alternam branco / cinzento pela ordem em que aparecem.
  let n = 0;
  const tone = (): "white" | "grey" => (n++ % 2 === 0 ? "white" : "grey");
  // As avaliações do Google têm fundo cinzento: a secção seguinte começa em branco.
  let reviewsDone = false;
  const afterReviews = () => {
    if (googleReviews && !reviewsDone) {
      reviewsDone = true;
      n = 0;
    }
    return tone();
  };
  const homeFaqs = faqs.filter((f) => !f.slug);

  return (
    <div className="flex min-h-full flex-1 flex-col bg-white">
      <ClinicJsonLd data={data} />
      <SiteHeader current="inicio" closures={data.closures} />
      <main className="flex flex-1 flex-col">
        <section className="relative w-full overflow-hidden bg-[#f4f3ef]">
          <span
            aria-hidden="true"
            className="absolute -top-40 -right-40 size-[620px] rounded-full shadow-[inset_0_0_0_1px_rgba(200,157,86,0.45)]"
          />
          <span
            aria-hidden="true"
            className="absolute -top-16 -right-16 size-[380px] rounded-full shadow-[inset_0_0_0_1px_rgba(200,157,86,0.3)]"
          />
          <div className="relative mx-auto flex max-w-[1200px] flex-wrap items-center gap-12 px-4 py-16 sm:px-6 sm:py-[88px]">
            <div className="flex min-w-0 flex-[999_1_480px] flex-col gap-5">
              <p className="m-0 flex items-center gap-3 text-xs font-bold tracking-[0.18em] text-[#7a5a22] uppercase">
                <span aria-hidden="true" className="h-px w-7 bg-[#c89d56]" />
                Rclinic · Vagos
              </p>
              <h1 className="text-brand m-0 text-4xl leading-[1.08] font-bold tracking-tight sm:text-[54px]">
                Fisioterapia e Pilates em Vagos
              </h1>
              <p className="m-0 max-w-[560px] text-xl leading-normal text-[#33475a]">
                Uma equipa de várias especialidades num só espaço:{" "}
                {disciplines
                  .map((d) => d.name.toLowerCase())
                  .join(", ")
                  .replace(/, ([^,]*)$/, " e $1")}
                .
              </p>
              <div className="mt-2 flex flex-wrap gap-3">
                <a
                  href={appLink("/cliente")}
                  className="bg-brand inline-flex min-h-13 items-center rounded-[14px] px-6 text-[17px] font-bold text-white shadow-[0_10px_24px_rgba(8,48,80,0.22),inset_0_1px_0_rgba(255,255,255,0.12)]"
                >
                  Marcar online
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
              {site.address ? (
                <p className="m-0 text-[15px] text-[#4a5b6b]">
                  {site.address}, {site.city}
                </p>
              ) : null}
            </div>
            <div className="flex min-w-0 flex-[1_1_340px] items-center justify-center">
              {hero ? (
                <HeroPhoto photo={hero} />
              ) : (
                <div className="shadow-card flex aspect-square w-full max-w-[340px] items-center justify-center rounded-full bg-white p-12">
                  {/* eslint-disable-next-line @next/next/no-img-element -- SVG estático */}
                  <img
                    src="/brand/logo-vertical.svg"
                    alt=""
                    aria-hidden="true"
                    className="h-auto w-full max-w-[200px]"
                  />
                </div>
              )}
            </div>
          </div>
        </section>

        {promotions.length ? (
          <Section label="Novidades e promoções" tone={tone()}>
            <h2 className="text-brand m-0 text-3xl font-bold">
              Novidades e promoções
            </h2>
            <ul className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-5 p-0">
              {promotions.map((p) => (
                <li
                  key={p.id}
                  className="flex flex-col gap-2 rounded-[22px] bg-[#fbf7ef] p-6 shadow-[inset_0_0_0_1px_#f1e3c4]"
                >
                  <h3 className="text-brand m-0 text-xl font-bold">
                    {p.title}
                  </h3>
                  {p.body ? (
                    <p className="m-0 text-[15px] leading-relaxed whitespace-pre-line text-[#33475a]">
                      {p.body}
                    </p>
                  ) : null}
                  {promoUntil(p.endsOn) ? (
                    <span className="mt-auto text-sm font-semibold text-[#6b5121]">
                      {promoUntil(p.endsOn)}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        <Section id="especialidades" label="Especialidades" tone={tone()}>
          <div className="flex flex-col gap-2.5">
            <h2 className="text-brand m-0 text-4xl font-bold">
              Especialidades
            </h2>
            <p className="m-0 max-w-[640px] text-lg text-[#4a5b6b]">
              Cada pessoa é acompanhada pelo profissional da área certa — e,
              quando faz sentido, por mais do que um.
            </p>
          </div>
          <ul className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-5 p-0">
            {disciplines.map((d) => (
              <li key={d.id} className={`${card} bg-white`}>
                <span className="text-xs font-extrabold tracking-wider text-[#6b5121]">
                  {d.short_label}
                </span>
                <h3 className="text-brand m-0 text-[21px] font-bold">
                  {d.name}
                </h3>
                {(d.description ?? DISCIPLINE_TEXT[d.id]) ? (
                  <p className="m-0 text-[15px] leading-relaxed text-[#33475a]">
                    {d.description ?? DISCIPLINE_TEXT[d.id]}
                  </p>
                ) : null}
                {d.slug ? (
                  <a
                    href={specialtyPath(d.slug)}
                    className="mt-auto pt-1 text-[15px] font-bold"
                    aria-label={`Saber mais sobre ${d.name}`}
                  >
                    Saber mais
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        </Section>

        {highlights.length ? (
          <Section
            id="o-que-nos-distingue"
            tone={tone()}
            label="O que nos distingue"
          >
            <div className="flex flex-col gap-2.5">
              <h2 className="text-brand m-0 text-4xl font-bold">
                O que nos distingue
              </h2>
              <p className="m-0 max-w-[640px] text-lg text-[#4a5b6b]">
                A forma como trabalhamos, em todas as especialidades.
              </p>
            </div>
            <ul
              data-testid="site-highlights"
              className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-5 p-0"
            >
              {highlights.map((h, i) => (
                <li key={h.id} className={card}>
                  <span
                    aria-hidden="true"
                    className="text-[28px] leading-none font-bold text-[#c89d56]"
                  >
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <h3 className="text-brand m-0 text-[20px] font-bold">
                    {h.title}
                  </h3>
                  <p className="m-0 text-[15px] leading-relaxed whitespace-pre-line text-[#33475a]">
                    {h.body}
                  </p>
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        <Section tone={tone()} label="O nosso espaço">
          <h2 className="text-brand m-0 text-4xl font-bold">O nosso espaço</h2>
          <ul className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-5 p-0">
            {[
              ["6", "gabinetes individuais"],
              ["2", "estúdios de Pilates"],
              ["1", "ginásio de reabilitação"],
              ["1", "sauna"],
            ].map(([n, label]) => (
              <li
                key={label}
                className="flex flex-col gap-1 rounded-[22px] bg-white p-6 shadow-[inset_0_3px_0_#c89d56,0_1px_2px_rgba(8,48,80,0.05),0_14px_34px_rgba(8,48,80,0.06)]"
              >
                <span className="text-brand text-[46px] leading-none font-extrabold tracking-tight">
                  {n}
                </span>
                <span className="text-base text-[#4a5b6b]">{label}</span>
              </li>
            ))}
          </ul>
          <PhotoGallery photos={gallery} />
        </Section>

        <Section label="Marcar é simples" tone={tone()}>
          <h2 className="text-brand m-0 text-4xl font-bold">
            Marcar é simples
          </h2>
          <ol className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-5 p-0">
            {[
              [
                "Crie a sua conta",
                "Com o seu email e telemóvel. Se já é cliente, fica ligado à sua ficha.",
              ],
              [
                "Escolha serviço, profissional e hora",
                "Veja as horas livres em tempo real, até 60 dias à frente.",
              ],
              [
                "Mude ou cancele quando precisar",
                "Na sua área de cliente, até 12 horas antes da marcação.",
              ],
            ].map(([t, d], i) => (
              <li
                key={t}
                className="shadow-card flex flex-col gap-2 rounded-[22px] bg-white p-6"
              >
                <span
                  aria-hidden="true"
                  className="bg-brand flex size-10 items-center justify-center rounded-full font-extrabold text-white shadow-[0_0_0_3px_#ffffff,0_0_0_4.5px_#c89d56]"
                >
                  {i + 1}
                </span>
                <h3 className="text-brand m-0 text-[19px] font-bold">{t}</h3>
                <p className="m-0 text-[15px] leading-relaxed text-[#33475a]">
                  {d}
                </p>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <a
              href={appLink("/cliente")}
              className="bg-brand inline-flex min-h-13 items-center rounded-[14px] px-6 text-[17px] font-bold text-white shadow-[0_10px_24px_rgba(8,48,80,0.22),inset_0_1px_0_rgba(255,255,255,0.12)]"
            >
              Entrar na área de cliente
            </a>
            {phone ? (
              <span className="text-base text-[#4a5b6b]">
                Prefere telefonar?{" "}
                <a href={`tel:${site.phone}`} className="font-bold">
                  {phone}
                </a>
              </span>
            ) : null}
          </div>
        </Section>

        {googleReviews ? <GoogleReviews /> : null}

        {team.length ? (
          <Section id="equipa" tone={afterReviews()} label="A equipa">
            <h2 className="text-brand m-0 text-4xl font-bold">A equipa</h2>
            <TeamCards people={team} />
          </Section>
        ) : null}

        {insurers.length ? (
          <InsurersSection insurers={insurers} tone={afterReviews()} />
        ) : null}

        <ArticlesSection
          articles={data.articles}
          tone={data.articles.length ? afterReviews() : "white"}
        />

        {homeFaqs.length ? (
          <FaqSection faqs={homeFaqs} tone={afterReviews()} />
        ) : null}
      </main>
      <SiteFooter site={site} />
    </div>
  );
}

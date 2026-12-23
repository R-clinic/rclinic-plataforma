import type { Metadata } from "next";
import Link from "next/link";
import { Section, SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { ArticleCards } from "@/components/site/SiteArticles";
import { ClinicJsonLd } from "@/components/site/ClinicJsonLd";
import { loadSite } from "@/lib/site/data";
import { pageMetadata } from "@/lib/site/seo";

export const metadata: Metadata = pageMetadata({
  title: "Conselhos e novidades — Rclinic, Vagos",
  description:
    "Artigos curtos da equipa da Rclinic: informação geral sobre fisioterapia, Pilates e as nossas especialidades.",
  path: "/conselhos",
});

/** «Conselhos e novidades»: todos os artigos publicados, os mais recentes primeiro. */
export default async function ArticlesPage() {
  const data = await loadSite();
  const { articles } = data;
  return (
    <div className="flex min-h-full flex-1 flex-col bg-white">
      <ClinicJsonLd data={data} />
      <SiteHeader current="conselhos" closures={data.closures} />
      <main className="flex flex-1 flex-col">
        <Section tone="grey" label="Conselhos e novidades">
          <nav aria-label="Onde está" className="text-sm text-[#4a5b6b]">
            <Link href="/" className="font-semibold">
              Início
            </Link>{" "}
            › <span aria-current="page">Conselhos e novidades</span>
          </nav>
          <h1 className="text-brand m-0 text-4xl font-bold sm:text-5xl">
            Conselhos e novidades
          </h1>
          <p className="m-0 max-w-[620px] text-xl leading-normal text-[#33475a]">
            Informação geral escrita pela nossa equipa. Não substitui uma
            avaliação por um profissional de saúde.
          </p>
          {articles.length ? (
            <ArticleCards articles={articles} />
          ) : (
            <p className="m-0 text-[#4a5b6b]" data-testid="articles-empty">
              Ainda não há artigos publicados.
            </p>
          )}
        </Section>
      </main>
      <SiteFooter site={data.site} />
    </div>
  );
}

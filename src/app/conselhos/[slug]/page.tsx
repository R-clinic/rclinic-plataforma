import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import {
  appLink,
  Section,
  SiteFooter,
  SiteHeader,
} from "@/components/site/SiteChrome";
import {
  ArticleBody,
  articleDate,
  ArticlesSection,
} from "@/components/site/SiteArticles";
import { ClinicJsonLd } from "@/components/site/ClinicJsonLd";
import { ARTICLE_SLUG, articlePath } from "@/lib/site/articles";
import { loadSite } from "@/lib/site/data";
import { bookingPath, specialtyPath } from "@/lib/site/format";
import { pageMetadata } from "@/lib/site/seo";

export const instant = false;

async function find(slug: string) {
  const data = await loadSite();
  const article = ARTICLE_SLUG.test(slug)
    ? (data.articles.find((a) => a.slug === slug) ?? null)
    : null;
  return { data, article };
}

export async function generateMetadata({
  params,
}: PageProps<"/conselhos/[slug]">): Promise<Metadata> {
  await connection();
  const { slug } = await params;
  const { article } = await find(slug);
  if (!article) return { title: "Página não encontrada" };
  return pageMetadata({
    title: `${article.title} — Rclinic`,
    description: article.summary,
    path: articlePath(slug),
  });
}

/** Um artigo «Conselhos e novidades», com o aviso e «Marcar» da especialidade. */
export default async function ArticlePage({
  params,
}: PageProps<"/conselhos/[slug]">) {
  await connection();
  const { slug } = await params;
  const { data, article: a } = await find(slug);
  if (!a) notFound();
  const others = data.articles.filter(
    (o) =>
      o.id !== a.id &&
      (a.disciplineSlug ? o.disciplineSlug === a.disciplineSlug : true),
  );
  const book =
    a.disciplineSlug && a.disciplineSlug !== "pilates"
      ? bookingPath(a.disciplineSlug)
      : "/cliente";

  return (
    <div className="flex min-h-full flex-1 flex-col bg-white">
      <ClinicJsonLd data={data} />
      <SiteHeader current="conselhos" closures={data.closures} />
      <main className="flex flex-1 flex-col">
        <Section label={a.title}>
          <nav aria-label="Onde está" className="text-sm text-[#4a5b6b]">
            <Link href="/" className="font-semibold">
              Início
            </Link>{" "}
            ›{" "}
            <Link href="/conselhos" className="font-semibold">
              Conselhos e novidades
            </Link>
          </nav>
          <article className="flex flex-col gap-5">
            <header className="flex max-w-[720px] flex-col gap-3">
              <p className="m-0 text-xs font-bold tracking-[0.12em] text-[#7a5a22] uppercase">
                {a.disciplineSlug && a.disciplineName ? (
                  <Link
                    href={
                      a.disciplineSlug === "pilates"
                        ? "/pilates"
                        : specialtyPath(a.disciplineSlug)
                    }
                  >
                    {a.disciplineName}
                  </Link>
                ) : (
                  "Conselhos"
                )}{" "}
                ·{" "}
                <time dateTime={a.publishedOn}>
                  {articleDate(a.publishedOn)}
                </time>
              </p>
              <h1 className="text-brand m-0 text-4xl leading-tight font-bold sm:text-5xl">
                {a.title}
              </h1>
              <p className="m-0 text-xl leading-normal text-[#33475a]">
                {a.summary}
              </p>
            </header>
            <ArticleBody body={a.body} />
            <p
              data-testid="article-notice"
              className="m-0 max-w-[720px] rounded-xl bg-[#f4f3ef] p-4 text-[15px] text-[#33475a]"
            >
              Informação geral. Não substitui a avaliação por um profissional de
              saúde: se tem dúvidas sobre o seu caso, fale connosco.
            </p>
            <div className="flex flex-wrap gap-3">
              <a
                href={appLink(book)}
                className="bg-brand inline-flex min-h-13 items-center rounded-[14px] px-6 text-[17px] font-bold text-white shadow-[0_10px_24px_rgba(8,48,80,0.22),inset_0_1px_0_rgba(255,255,255,0.12)]"
              >
                Marcar online
              </a>
              <Link
                href="/contactos"
                className="text-brand inline-flex min-h-13 items-center rounded-[14px] bg-white px-6 text-[17px] font-bold shadow-[inset_0_0_0_1px_#e6e2d9]"
              >
                Contactos
              </Link>
            </div>
          </article>
        </Section>
        <ArticlesSection articles={others} tone="grey" title="Outros artigos" />
      </main>
      <SiteFooter site={data.site} />
    </div>
  );
}

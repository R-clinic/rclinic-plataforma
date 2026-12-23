import Link from "next/link";
import { Section } from "@/components/site/SiteChrome";
import type { SiteArticle } from "@/lib/site/data";
import {
  articleBlocks,
  articlePath,
  ARTICLES_PATH,
  readingMinutes,
} from "@/lib/site/articles";
import { formatFullDate } from "@/lib/time/format";

export function articleDate(day: string): string {
  return formatFullDate(`${day}T12:00:00Z`);
}

/** Cartões com os artigos (título, resumo, data). */
export function ArticleCards({ articles }: { articles: SiteArticle[] }) {
  return (
    <ul
      data-testid="article-list"
      className="m-0 grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-2 lg:grid-cols-3"
    >
      {articles.map((a) => (
        <li key={a.id}>
          <Link
            href={articlePath(a.slug)}
            data-testid="article-card"
            className="shadow-card flex h-full flex-col gap-2 rounded-[22px] bg-white p-6 no-underline"
          >
            <span className="text-xs font-bold tracking-[0.12em] text-[#7a5a22] uppercase">
              {a.disciplineName ?? "Conselhos"}
            </span>
            <span className="text-brand text-xl leading-snug font-bold">
              {a.title}
            </span>
            <span className="text-[15px] leading-relaxed text-[#33475a]">
              {a.summary}
            </span>
            <span className="mt-auto pt-2 text-sm text-[#5b6b7a]">
              {articleDate(a.publishedOn)} · {readingMinutes(a.body)} min de
              leitura
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Secção com os artigos mais recentes (página inicial e de cada especialidade). */
export function ArticlesSection({
  articles,
  tone,
  title = "Conselhos e novidades",
  max = 3,
}: {
  articles: SiteArticle[];
  tone: "white" | "grey";
  title?: string;
  max?: number;
}) {
  if (!articles.length) return null;
  return (
    <Section id="conselhos" tone={tone} label={title}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-brand m-0 text-3xl font-bold sm:text-4xl">
          {title}
        </h2>
        {articles.length > max ? (
          <Link href={ARTICLES_PATH} className="text-brand font-bold">
            Ver todos ›
          </Link>
        ) : null}
      </div>
      <ArticleCards articles={articles.slice(0, max)} />
    </Section>
  );
}

/** Corpo do artigo: parágrafos, subtítulos e listas (sempre como texto). */
export function ArticleBody({ body }: { body: string }) {
  return (
    <div
      data-testid="article-body"
      className="flex max-w-[720px] flex-col gap-4 text-[17px] leading-relaxed text-[#33475a]"
    >
      {articleBlocks(body).map((b, i) =>
        b.kind === "h" ? (
          <h2 key={i} className="text-brand m-0 mt-2 text-2xl font-bold">
            {b.text}
          </h2>
        ) : b.kind === "ul" ? (
          <ul
            key={i}
            className="m-0 flex list-disc flex-col gap-1.5 pl-6 marker:text-[#c89d56]"
          >
            {b.items.map((it, j) => (
              <li key={j}>{it}</li>
            ))}
          </ul>
        ) : (
          <p key={i} className="m-0">
            {b.text}
          </p>
        ),
      )}
    </div>
  );
}

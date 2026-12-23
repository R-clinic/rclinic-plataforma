/**
 * «Conselhos e novidades» do site: validação (Definições → Site) e texto em blocos.
 * O texto escreve-se simples: linha em branco = parágrafo; «## » = subtítulo; «- » = ponto de lista.
 */

export const ARTICLES_PATH = "/conselhos";
export const ARTICLE_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function articlePath(slug: string): string {
  return `${ARTICLES_PATH}/${slug}`;
}

export type ArticleInput = {
  title: string;
  summary: string;
  body: string;
  /** Especialidade (aparece também na página dela) ou "" = geral. */
  disciplineId: string;
  /** Dia de publicação (AAAA-MM-DD, hora de Lisboa). */
  publishedOn: string;
  isActive: boolean;
};

export function parseArticle(v: ArticleInput):
  | {
      ok: true;
      row: {
        title: string;
        summary: string;
        body: string;
        discipline_id: string | null;
        published_on: string;
        is_active: boolean;
      };
    }
  | { ok: false; message: string } {
  const title = v.title.trim().replace(/\s+/g, " ");
  if (title.length < 5 || title.length > 120)
    return { ok: false, message: "Título entre 5 e 120 caracteres." };
  const summary = v.summary.trim().replace(/\s+/g, " ");
  if (summary.length < 10 || summary.length > 300)
    return { ok: false, message: "Resumo entre 10 e 300 caracteres." };
  const body = v.body
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+$/gm, "")
    .trim();
  if (body.length < 50 || body.length > 12000)
    return { ok: false, message: "Texto entre 50 e 12 000 caracteres." };
  const d = v.disciplineId.trim();
  if (d && !/^[a-z0-9_]{1,40}$/.test(d))
    return { ok: false, message: "Escolhe a especialidade." };
  const day = v.publishedOn.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day)))
    return { ok: false, message: "Escolhe o dia de publicação." };
  return {
    ok: true,
    row: {
      title,
      summary,
      body,
      discipline_id: d || null,
      published_on: day,
      is_active: v.isActive,
    },
  };
}

export type ArticleBlock =
  | { kind: "p"; text: string }
  | { kind: "h"; text: string }
  | { kind: "ul"; items: string[] };

/** Texto → blocos para mostrar (sem HTML: o texto aparece sempre como texto). */
export function articleBlocks(body: string): ArticleBlock[] {
  const out: ArticleBlock[] = [];
  for (const chunk of body.replace(/\r\n/g, "\n").split(/\n\s*\n/)) {
    const lines = chunk
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    let para: string[] = [];
    const flush = () => {
      if (para.length) out.push({ kind: "p", text: para.join(" ") });
      para = [];
    };
    for (const line of lines) {
      if (line.startsWith("## ")) {
        flush();
        out.push({ kind: "h", text: line.slice(3).trim() });
      } else if (/^[-•]\s+/.test(line)) {
        flush();
        const item = line.replace(/^[-•]\s+/, "");
        const last = out[out.length - 1];
        if (last?.kind === "ul") last.items.push(item);
        else out.push({ kind: "ul", items: [item] });
      } else {
        para.push(line);
      }
    }
    flush();
  }
  return out;
}

/** Minutos de leitura (≈ 200 palavras por minuto, pelo menos 1). */
export function readingMinutes(body: string): number {
  const words = body.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

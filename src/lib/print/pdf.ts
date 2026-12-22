import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import type { ClinicInfo } from "@/components/print/Letterhead";
import type { Segment } from "@/lib/agenda/presence";
import { formatPhonePt } from "@/lib/site/format";
import { LOGO_VERTICAL, SYMBOL, type BrandShape } from "./brand-paths";

/**
 * PDF A4 das declarações, para enviar por email (o mesmo conteúdo da página que se
 * imprime): cabeçalho com o logótipo e os dados da empresa, título, texto, local e
 * data, assinatura de quem emite e carimbo da empresa.
 */
export type DeclarationPdf = {
  info: ClinicInfo | null;
  title: string;
  /** Linha «Utente: …» por baixo do título (documentos clínicos). */
  subject?: Segment[];
  /** Parágrafos; cada um com pedaços a negrito ou não. */
  paragraphs: Segment[][];
  placeDate: string;
  signer: string;
  signerLine: string;
};

const BLUE = rgb(8 / 255, 48 / 255, 80 / 255);
const GOLD = rgb(200 / 255, 157 / 255, 86 / 255);
const INK = rgb(11 / 255, 31 / 255, 51 / 255);
const GREY = rgb(51 / 255, 71 / 255, 90 / 255);
const W = 595.28;
const H = 841.89;
const M = 56;

type Fonts = { regular: PDFFont; bold: PDFFont };

/** As fontes do PDF só têm o alfabeto latino: o que não couber vira «?». */
function safe(font: PDFFont, s: string): string {
  let out = "";
  for (const ch of s.replace(/\t/g, "  ")) {
    try {
      font.encodeText(ch);
      out += ch;
    } catch {
      out += "?";
    }
  }
  return out;
}

function shape(
  page: PDFPage,
  s: BrandShape,
  left: number,
  top: number,
  height: number,
) {
  const [vx, vy, , vh] = s.viewBox;
  const scale = height / vh;
  for (const p of s.paths)
    page.drawSvgPath(p.d, {
      x: left - vx * scale,
      y: top + vy * scale,
      scale,
      color: p.gold ? GOLD : BLUE,
      borderWidth: 0,
    });
  return (s.viewBox[2] * height) / vh;
}

type Word = { text: string; bold: boolean };

/** Parte os pedaços em linhas que cabem na largura. */
export function wrapSegments(
  segments: Segment[],
  width: number,
  measure: (text: string, bold: boolean) => number,
): Word[][] {
  const lines: Word[][] = [];
  let line: Word[] = [];
  let used = 0;
  const push = () => {
    lines.push(line);
    line = [];
    used = 0;
  };
  for (const seg of segments) {
    const bold = Boolean(seg.bold);
    const parts = seg.text.split(/(\n| +)/);
    for (const part of parts) {
      if (part === "") continue;
      if (part === "\n") {
        push();
        continue;
      }
      const isSpace = /^ +$/.test(part);
      if (isSpace && line.length === 0) continue;
      const w = measure(part, bold);
      if (!isSpace && used + w > width && line.length > 0) {
        while (line.length && /^ +$/.test(line[line.length - 1].text))
          line.pop();
        push();
      }
      line.push({ text: part, bold });
      used += w;
    }
  }
  if (line.length) push();
  return lines;
}

export async function buildDeclarationPdf(
  d: DeclarationPdf,
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(d.title);
  pdf.setAuthor(d.info?.company_name || "Rclinic");
  pdf.setCreator("Rclinic");
  pdf.setProducer("Rclinic");
  const f: Fonts = {
    regular: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
  };
  const fontOf = (bold: boolean) => (bold ? f.bold : f.regular);
  const measure = (size: number) => (text: string, bold: boolean) =>
    fontOf(bold).widthOfTextAtSize(safe(fontOf(bold), text), size);

  let page = pdf.addPage([W, H]);
  let y = H - M;

  // Cabeçalho: logótipo à esquerda, dados da empresa à direita, linha azul.
  shape(page, LOGO_VERTICAL, M, y, 72);
  const info = d.info;
  const place = [
    info?.address,
    [info?.postal_code, info?.city].filter(Boolean).join(" "),
  ]
    .filter(Boolean)
    .join(", ");
  const right = [
    info?.company_name ? { t: info.company_name, b: true } : null,
    place ? { t: place, b: false } : null,
    {
      t: [formatPhonePt(info?.phone_e164), info?.email]
        .filter(Boolean)
        .join(" · "),
      b: false,
    },
    {
      t: [
        info?.nif ? `NIF ${info.nif}` : null,
        info?.ers_number ? `ERS n.º ${info.ers_number}` : null,
      ]
        .filter(Boolean)
        .join(" · "),
      b: false,
    },
  ].filter((l): l is { t: string; b: boolean } => Boolean(l && l.t));
  let ry = y - 9;
  for (const l of right) {
    const font = fontOf(l.b);
    const t = safe(font, l.t);
    page.drawText(t, {
      x: W - M - font.widthOfTextAtSize(t, 8.5),
      y: ry,
      size: 8.5,
      font,
      color: GREY,
    });
    ry -= 13;
  }
  y -= 86;
  page.drawLine({
    start: { x: M, y },
    end: { x: W - M, y },
    thickness: 2,
    color: BLUE,
  });
  y -= 40;

  // Título.
  const title = safe(f.bold, d.title.toUpperCase());
  page.drawText(title, {
    x: (W - f.bold.widthOfTextAtSize(title, 14)) / 2,
    y,
    size: 14,
    font: f.bold,
    color: INK,
  });
  y -= 34;

  const size = 11.5;
  const lead = 18;
  const width = W - 2 * M;
  const drawLines = (lines: Word[][], s = size, l = lead) => {
    for (const line of lines) {
      if (y < M + 40) {
        page = pdf.addPage([W, H]);
        y = H - M;
      }
      let x = M;
      for (const w of line) {
        const font = fontOf(w.bold);
        const t = safe(font, w.text);
        page.drawText(t, { x, y, size: s, font, color: INK });
        x += font.widthOfTextAtSize(t, s);
      }
      y -= l;
    }
  };

  if (d.subject?.length) {
    drawLines(wrapSegments(d.subject, width, measure(10.5)), 10.5, 16);
    y -= 10;
  }
  for (const para of d.paragraphs) {
    drawLines(wrapSegments(para, width, measure(size)));
    y -= 8;
  }

  // Rodapé: local e data, assinatura e carimbo (numa página nova se não couber).
  const footer = 150;
  if (y - footer < M) {
    page = pdf.addPage([W, H]);
    y = H - M;
  }
  const fy = Math.min(y - 30, M + footer - 20);
  page.drawText(safe(f.regular, d.placeDate), {
    x: M,
    y: fy,
    size: 10,
    font: f.regular,
    color: INK,
  });
  const sy = fy - 70;
  page.drawLine({
    start: { x: M, y: sy },
    end: { x: M + 205, y: sy },
    thickness: 0.8,
    color: INK,
  });
  page.drawText(safe(f.bold, d.signer), {
    x: M,
    y: sy - 14,
    size: 10,
    font: f.bold,
    color: INK,
  });
  drawWrapped(page, f.regular, d.signerLine, M, sy - 28, 205, 9.5, 13);

  // Carimbo: caixa com contorno duplo, símbolo e dados da empresa.
  const bw = 190;
  const bh = 62;
  const bx = W - M - bw;
  const by = sy - 40;
  for (const inset of [0, 3])
    page.drawRectangle({
      x: bx + inset,
      y: by + inset,
      width: bw - 2 * inset,
      height: bh - 2 * inset,
      borderColor: BLUE,
      borderWidth: 1,
    });
  const symW = shape(page, SYMBOL, bx + 10, by + bh - 14, 32);
  const tx = bx + 16 + symW;
  const tw = bw - (tx - bx) - 8;
  const stamp = [
    { t: (info?.company_name || "Rclinic").toUpperCase(), b: true },
    place ? { t: place, b: false } : null,
    {
      t: [
        info?.nif ? `NIF ${info.nif}` : null,
        info?.ers_number ? `ERS n.º ${info.ers_number}` : null,
      ]
        .filter(Boolean)
        .join(" · "),
      b: false,
    },
  ].filter((l): l is { t: string; b: boolean } => Boolean(l && l.t));
  let stY = by + bh - 16;
  for (const l of stamp)
    stY = drawWrapped(page, fontOf(l.b), l.t, tx, stY, tw, 7.5, 9.5, BLUE);

  return pdf.save();
}

/** Texto simples com quebras de linha; devolve o y seguinte. */
function drawWrapped(
  page: PDFPage,
  font: PDFFont,
  text: string,
  x: number,
  y: number,
  width: number,
  size: number,
  lead: number,
  color = INK,
): number {
  const lines = wrapSegments([{ text }], width, (t) =>
    font.widthOfTextAtSize(safe(font, t), size),
  );
  for (const line of lines) {
    page.drawText(safe(font, line.map((w) => w.text).join("")), {
      x,
      y,
      size,
      font,
      color,
    });
    y -= lead;
  }
  return y;
}

/** Corpo dos documentos clínicos (texto com quebras) em parágrafos. */
export function textParagraphs(body: string): Segment[][] {
  return body
    .replace(/\r\n?/g, "\n")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => [{ text: p }]);
}

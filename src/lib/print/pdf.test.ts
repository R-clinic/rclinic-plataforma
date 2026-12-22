import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { buildDeclarationPdf, textParagraphs, wrapSegments } from "./pdf";

const measure = (t: string) => t.length;

describe("wrapSegments", () => {
  it("parte por palavras sem passar a largura", () => {
    const lines = wrapSegments([{ text: "aaa bbb ccc ddd" }], 8, measure);
    expect(lines.map((l) => l.map((w) => w.text).join(""))).toEqual([
      "aaa bbb",
      "ccc ddd",
    ]);
  });

  it("mantém o negrito de cada pedaço e as quebras de linha", () => {
    const lines = wrapSegments(
      [{ text: "Olá " }, { text: "Ana", bold: true }, { text: "\nfim" }],
      50,
      measure,
    );
    expect(lines).toEqual([
      [
        { text: "Olá", bold: false },
        { text: " ", bold: false },
        { text: "Ana", bold: true },
      ],
      [{ text: "fim", bold: false }],
    ]);
  });
});

describe("textParagraphs", () => {
  it("separa por linhas em branco", () => {
    expect(textParagraphs("um\nlinha\r\n\r\ndois\n\n\n")).toEqual([
      [{ text: "um\nlinha" }],
      [{ text: "dois" }],
    ]);
  });
});

describe("buildDeclarationPdf", () => {
  it("faz um PDF A4 (com acentos e caracteres que a fonte não tem)", async () => {
    const bytes = await buildDeclarationPdf({
      info: {
        company_name: "Rclinic, Lda.",
        nif: "500000000",
        address: "Rua da Clínica, 1",
        postal_code: "3840-000",
        city: "Vagos",
        phone_e164: "+351912345678",
        email: "geral@exemplo.pt",
        ers_number: "12345",
      },
      title: "Declaração de presença",
      paragraphs: [
        [
          { text: "Declara-se que " },
          { text: "Ana Conceição 😀 ≥", bold: true },
        ],
      ],
      placeDate: "Vagos, 22 de dezembro de 2026",
      signer: "Rita Receção",
      signerLine: "Pela Rclinic, Lda.",
    });
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-");
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    expect(Math.round(doc.getPage(0).getWidth())).toBe(595);
    expect(doc.getTitle()).toBe("Declaração de presença");
  });

  it("texto comprido passa para outra página", async () => {
    const long = Array.from({ length: 60 }, () => [
      {
        text: "Uma linha de texto bastante comprida para encher a página toda.",
      },
    ]);
    const doc = await PDFDocument.load(
      await buildDeclarationPdf({
        info: null,
        title: "Relatório",
        paragraphs: long,
        placeDate: "hoje",
        signer: "X",
        signerLine: "Y",
      }),
    );
    expect(doc.getPageCount()).toBeGreaterThan(1);
  });
});

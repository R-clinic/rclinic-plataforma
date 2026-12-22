import { describe, expect, it } from "vitest";
import { documentEmail } from "./document-email";

describe("documentEmail", () => {
  const e = documentEmail({ firstName: "Ana", day: "2026-12-22" });

  it("não diz que documento é (nem nada de saúde)", () => {
    const all =
      `${e.subject}\n${e.text}\n${e.html}\n${e.attachmentName}`.toLowerCase();
    for (const w of [
      "inaptid",
      "presença",
      "sessões",
      "fisioterapia",
      "relatório",
      "consulta",
      "declara",
    ])
      expect(all).not.toContain(w);
    expect(e.subject).toBe("Documento da Rclinic");
    expect(e.attachmentName).toBe("Rclinic-documento-2026-12-22.pdf");
  });

  it("cumprimenta pelo primeiro nome e escapa o HTML", () => {
    expect(e.text.startsWith("Olá Ana,")).toBe(true);
    expect(
      documentEmail({ firstName: "<b>", day: "2026-12-22" }).html,
    ).toContain("&lt;b&gt;");
    expect(
      documentEmail({ firstName: null, day: "2026-12-22" }).text.startsWith(
        "Olá,",
      ),
    ).toBe(true);
  });
});

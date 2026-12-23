import { describe, expect, it } from "vitest";
import { clinicJsonLd, faqJsonLd, jsonLdText, pageMetadata } from "./seo";

const site = {
  address: "Rua de Teste, 1",
  postalCode: "3840-000",
  city: "Vagos",
  phone: "+351234000000",
  email: "geral@exemplo.pt",
  mapsUrl: null,
};

describe("dados para o Google", () => {
  it("clínica com morada, telefone e especialidades conhecidas", () => {
    const j = clinicJsonLd(
      {
        site,
        disciplines: [
          { id: "physio", name: "Fisioterapia", slug: "fisioterapia" },
          { id: "pilates", name: "Pilates", slug: "pilates" },
          { id: "psychology", name: "Psicologia", slug: "psicologia" },
        ],
      },
      "https://rclinicvagos.pt",
    );
    expect(j["@type"]).toBe("MedicalClinic");
    expect(j.telephone).toBe("+351234000000");
    expect(j.address).toMatchObject({
      streetAddress: "Rua de Teste, 1",
      postalCode: "3840-000",
      addressLocality: "Vagos",
      addressCountry: "PT",
    });
    expect(j.medicalSpecialty).toEqual(["Physiotherapy"]);
    expect(j.department).toEqual([
      expect.objectContaining({
        url: "https://rclinicvagos.pt/especialidades/fisioterapia",
      }),
      expect.objectContaining({ url: "https://rclinicvagos.pt/pilates" }),
      expect.objectContaining({
        url: "https://rclinicvagos.pt/especialidades/psicologia",
      }),
    ]);
    expect(j).not.toHaveProperty("hasMap");
  });
  it("só o que está preenchido", () => {
    const j = clinicJsonLd(
      {
        site: {
          ...site,
          address: null,
          postalCode: null,
          phone: null,
          email: null,
        },
        disciplines: [],
      },
      "https://x.pt",
    );
    expect(j).not.toHaveProperty("telephone");
    expect(j).not.toHaveProperty("email");
    expect(j).not.toHaveProperty("medicalSpecialty");
    expect(j.address).toEqual({
      "@type": "PostalAddress",
      addressLocality: "Vagos",
      addressCountry: "PT",
    });
  });
  it("fotografias da página inicial entram como imagens da clínica", () => {
    const j = clinicJsonLd(
      {
        site,
        disciplines: [],
        photos: [
          { id: "a", slug: null },
          { id: "b", slug: "fisioterapia" },
        ],
      },
      "https://x.pt",
    );
    expect(j.image).toEqual([
      "https://x.pt/fotos/a",
      "https://x.pt/brand/partilha.png",
    ]);
  });
  it("o texto nunca fecha a etiqueta <script>", () => {
    expect(jsonLdText({ a: "</script><b>" })).not.toContain("<");
  });
  it("pré-visualização ao partilhar e endereço oficial", () => {
    const m = pageMetadata({
      title: "Pilates em Vagos — Rclinic",
      description: "Aulas.",
      path: "/pilates",
    });
    expect(m.title).toEqual({ absolute: "Pilates em Vagos — Rclinic" });
    expect(String(m.alternates?.canonical)).toMatch(/\/pilates$/);
    expect(m.openGraph?.images).toEqual([
      expect.objectContaining({ url: "/brand/partilha.png", width: 1200 }),
    ]);
  });
});

describe("faqJsonLd", () => {
  it("perguntas no formato do Google", () => {
    expect(faqJsonLd([])).toBeNull();
    expect(faqJsonLd([{ question: "Como marco?", answer: "Online." }])).toEqual(
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: [
          {
            "@type": "Question",
            name: "Como marco?",
            acceptedAnswer: { "@type": "Answer", text: "Online." },
          },
        ],
      },
    );
  });
});

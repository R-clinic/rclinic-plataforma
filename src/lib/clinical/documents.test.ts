import { describe, expect, it } from "vitest";
import {
  reportDraft,
  sessionRequestDraft,
  unfitnessDraft,
  unfitnessUntil,
} from "./documents";
import type { ClinicalEntry, ClinicalEpisode } from "./types";

const ep: ClinicalEpisode = {
  id: "e1",
  discipline_id: "physio",
  discipline: "Fisioterapia",
  title: "Lombalgia",
  opened_on: "2026-10-01",
  closed_on: null,
  close_note: null,
  close_reason: null,
  events: [],
  author: "Ana",
  restricted: false,
  team: [],
  authorized: null,
};
const entry = (kind: ClinicalEntry["kind"], vas: number | null, at: string) =>
  ({
    id: at,
    episode_id: "e1",
    discipline_id: "physio",
    kind,
    pain_vas: vas,
    created_at: at,
  }) as ClinicalEntry;

describe("reportDraft", () => {
  it("resume o acompanhamento, as sessões e a evolução da dor", () => {
    const t = reportDraft(
      ep,
      [
        entry("assessment", 7, "2026-10-01T10:00:00Z"),
        entry("session", 5, "2026-10-08T10:00:00Z"),
        entry("session", 2, "2026-10-15T10:00:00Z"),
        {
          ...entry("reassessment", null, "2026-10-20T10:00:00Z"),
          data: {
            clinical: {
              diagnosis_primary: "Lombalgia mecânica",
              prognosis: "favorable",
            },
          },
        } as ClinicalEntry,
      ],
      "Fisioterapia",
    );
    expect(t).toContain("Motivo do acompanhamento: Lombalgia.");
    expect(t).toContain("desde 01/10/2026");
    expect(t).toContain("Sessões realizadas: 2.");
    expect(t).toContain("7/10 no início e 2/10 no último registo");
    expect(t).toContain("Diagnóstico: Lombalgia mecânica.");
    expect(t).toContain("Prognóstico: favorável.");
  });
});

describe("unfitnessDraft", () => {
  it("texto com nome, especialidade e período", () => {
    const t = unfitnessDraft({
      clientName: "João Silva",
      disciplineName: "Fisioterapia",
      from: "2026-11-30",
      to: "2026-12-14",
      activity: "",
    });
    expect(t).toContain("João Silva");
    expect(t).toContain("entre 30/11/2026 e 14/12/2026");
    expect(t).toContain("atividade física / desportiva");
  });
});

describe("unfitnessUntil", () => {
  it("conta o primeiro dia e respeita o fim do mês", () => {
    expect(unfitnessUntil("2026-12-07", "1w")).toBe("2026-12-13");
    expect(unfitnessUntil("2026-12-07", "2w")).toBe("2026-12-20");
    expect(unfitnessUntil("2026-12-07", "1m")).toBe("2027-01-06");
    expect(unfitnessUntil("2026-01-31", "1m")).toBe("2026-02-28");
    expect(unfitnessUntil("2026-02-01", "1m")).toBe("2026-02-28");
    expect(unfitnessUntil("2026-12-07", "3m")).toBe("2027-03-06");
  });
});

describe("sessionRequestDraft", () => {
  it("pedido com o n.º de sessões, o motivo e os cinco códigos", () => {
    const t = sessionRequestDraft({
      clientName: "Ana Teste",
      sessions: 20,
      reason: "um hallux valgus",
    });
    expect(t).toMatch(
      /^Peço, atenciosamente, 20 sessões de fisioterapia em nome de Ana Teste, por apresentar sintomatologia referente a um hallux valgus,/,
    );
    for (const c of ["2380", "2340", "2345", "2338", "2343"])
      expect(t).toContain(`\n${c} - `);
  });
  it("com seguro: linha da entidade e do n.º de beneficiário no fim", () => {
    const base = { clientName: "Ana Teste", sessions: 10, reason: "x" };
    expect(
      sessionRequestDraft({
        ...base,
        insurance: { name: "Médis", memberNumber: "123456" },
      }),
    ).toMatch(/\n\nEntidade: Médis \(n\.º de beneficiário 123456\)\.$/);
    expect(
      sessionRequestDraft({
        ...base,
        insurance: { name: "ADSE", memberNumber: null },
      }),
    ).toMatch(/\nEntidade: ADSE\.$/);
    expect(sessionRequestDraft(base)).not.toContain("Entidade");
  });
  it("com o sexo da ficha diz «da utente» / «do utente»", () => {
    const base = { clientName: "Ana Teste", sessions: 10, reason: "x" };
    expect(sessionRequestDraft({ ...base, clientSex: "female" })).toContain(
      "sessões de fisioterapia da utente Ana Teste,",
    );
    expect(sessionRequestDraft({ ...base, clientSex: "male" })).toContain(
      "sessões de fisioterapia do utente Ana Teste,",
    );
    expect(sessionRequestDraft({ ...base, clientSex: null })).toContain(
      "em nome de Ana Teste,",
    );
  });
  it("sem motivo deixa o espaço marcado", () => {
    expect(
      sessionRequestDraft({ clientName: "A", sessions: 10, reason: " " }),
    ).toContain("referente a [motivo],");
  });
});

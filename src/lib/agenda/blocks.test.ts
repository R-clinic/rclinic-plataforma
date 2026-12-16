import { describe, expect, it } from "vitest";
import { blockLabel, parseBlockForm } from "./blocks";

const base = {
  staffId: "52300000-0000-0000-0000-000000000003",
  dateKey: "2026-12-21",
  start: "10:00",
  end: "11:00",
  kind: "meeting",
};

describe("parseBlockForm", () => {
  it("aceita um bloqueio simples", () => {
    const r = parseBlockForm({ ...base, note: "  Com o hospital " });
    expect(r).toEqual({
      ok: true,
      value: {
        ...base,
        note: "Com o hospital",
        dates: ["2026-12-21"],
      },
    });
  });

  it("nota vazia fica sem nota", () => {
    const r = parseBlockForm({ ...base, note: "   " });
    expect(r.ok && r.value.note).toBeNull();
  });

  it("recusa fim antes do início, tipo desconhecido e sem profissional", () => {
    expect(parseBlockForm({ ...base, end: "09:00" }).ok).toBe(false);
    expect(parseBlockForm({ ...base, end: "10:00" }).ok).toBe(false);
    expect(parseBlockForm({ ...base, kind: "ferias" }).ok).toBe(false);
    expect(parseBlockForm({ ...base, staffId: "" }).ok).toBe(false);
    expect(parseBlockForm({ ...base, note: "x".repeat(201) }).ok).toBe(false);
  });

  it("repete todas as semanas até ao dia escolhido", () => {
    const r = parseBlockForm({
      ...base,
      repeat: "weekly",
      until: "2027-01-04",
    });
    expect(r.ok && r.value.dates).toEqual([
      "2026-12-21",
      "2026-12-28",
      "2027-01-04",
    ]);
  });

  it("repetir exige um 'até' depois do primeiro dia", () => {
    expect(parseBlockForm({ ...base, repeat: "weekly", until: "" }).ok).toBe(
      false,
    );
    expect(
      parseBlockForm({ ...base, repeat: "weekly", until: "2026-12-21" }).ok,
    ).toBe(false);
  });
});

describe("blockLabel", () => {
  it("mostra a nota só quando há", () => {
    expect(blockLabel("lunch")).toBe("Almoço");
    expect(blockLabel("meeting", "Equipa")).toBe("Reunião — Equipa");
  });
});

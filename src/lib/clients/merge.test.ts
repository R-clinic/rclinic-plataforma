import { describe, expect, it } from "vitest";
import { mergeErrorMessage, mergeSummary, parseMergePreview } from "./merge";

describe("juntar fichas", () => {
  it("lê a pré-visualização da BD", () => {
    const p = parseMergePreview({
      counts: { appointments: 3, clinical: 2, payments: "1", other: 9 },
      conflict: null,
    });
    expect(p.conflict).toBeNull();
    expect(p.counts.appointments).toBe(3);
    expect(p.counts.payments).toBe(1);
    expect(p.counts.packs).toBe(0);
    expect(mergeSummary(p.counts)).toEqual([
      "Marcações: 3",
      "Pagamentos e faturas: 1",
      "Registos da ficha clínica: 2",
    ]);
  });
  it("aguenta respostas vazias", () => {
    const p = parseMergePreview(null);
    expect(mergeSummary(p.counts)).toEqual([]);
    expect(p.conflict).toBeNull();
  });
  it("explica as recusas", () => {
    expect(mergeErrorMessage("merge_pilates")).toContain("Pilates");
    expect(mergeErrorMessage("merge_two_accounts")).toContain(
      "área de cliente",
    );
    expect(mergeErrorMessage("x")).toBe("Não foi possível juntar as fichas.");
  });
});

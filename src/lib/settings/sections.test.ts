import { describe, expect, it } from "vitest";
import { areaOf, SETTINGS_AREAS, SETTINGS_SECTIONS } from "./sections";

describe("definições por áreas", () => {
  it("cada entrada com página pede uma permissão", () => {
    for (const a of SETTINGS_AREAS)
      for (const i of a.items)
        expect(Boolean(i.href) === Boolean(i.perm)).toBe(true);
  });

  it("as que ainda não existem dizem quando chegam", () => {
    for (const a of SETTINGS_AREAS)
      for (const i of a.items) if (!i.href) expect(i.soon).toBeTruthy();
  });

  it("descobre a área da página", () => {
    expect(areaOf("/definicoes/equipa/123")).toBe("Agenda e equipa");
    expect(areaOf("/definicoes/servicos")).toBe("Preços e faturação");
    expect(areaOf("/definicoes/pilates")).toBe("Pilates");
    expect(areaOf("/definicoes")).toBeNull();
  });

  it("as páginas não se repetem", () => {
    const hrefs = SETTINGS_SECTIONS.map((s) => s.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});

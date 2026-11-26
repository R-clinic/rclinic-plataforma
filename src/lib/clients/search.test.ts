import { describe, expect, it } from "vitest";
import { clientSearchFilter } from "./search";

describe("clientSearchFilter", () => {
  it("pesquisa curta não procura", () => {
    expect(clientSearchFilter(" a ")).toBeNull();
    expect(clientSearchFilter("%%")).toBeNull();
  });

  it("nome: procura no nome, email e n.º do Zappy", () => {
    expect(clientSearchFilter("Maria")).toBe(
      "full_name.ilike.%Maria%,email.ilike.%Maria%,legacy_ref.eq.Maria",
    );
  });

  it("telemóvel em qualquer formato", () => {
    const f = clientSearchFilter("912 345 678")!;
    expect(f).toContain("phone_e164.eq.+351912345678");
    expect(f).toContain("phone_alt_e164.eq.+351912345678");
  });

  it("NIF com 9 algarismos", () => {
    expect(clientSearchFilter("123456789")).toContain("nif.eq.123456789");
  });

  it("tira caracteres que estragariam o filtro", () => {
    const f = clientSearchFilter('a,b(c)"d:e')!;
    expect(f.startsWith("full_name.ilike.%a b c  d e%")).toBe(true);
    expect(f).not.toMatch(/[()"]/);
  });
});

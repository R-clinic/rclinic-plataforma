import { describe, expect, it } from "vitest";
import { clientSearchFilter, contactSearchArgs } from "./search";

const ID = "11111111-1111-4111-8111-111111111111";

describe("clientSearchFilter", () => {
  it("pesquisa curta não procura", () => {
    expect(clientSearchFilter(" a ")).toBeNull();
    expect(clientSearchFilter("%%")).toBeNull();
  });

  it("nome: procura no nome e no n.º do Zappy", () => {
    expect(clientSearchFilter("Maria")).toBe(
      "full_name.ilike.%Maria%,legacy_ref.eq.Maria",
    );
  });

  it("junta os clientes encontrados pelos contactos", () => {
    expect(clientSearchFilter("912 345 678", [ID])).toContain(`id.in.(${ID})`);
    expect(clientSearchFilter("Maria", ["x)"])).not.toContain("id.in");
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

describe("contactSearchArgs", () => {
  it("telemóvel em qualquer formato", () => {
    expect(contactSearchArgs("912 345 678")).toEqual({
      p_phone: "+351912345678",
      p_email: undefined,
    });
  });
  it("texto procura no email", () => {
    expect(contactSearchArgs("Maria@x")?.p_email).toBe("maria@x");
  });
  it("NIF não é contacto", () => {
    expect(contactSearchArgs("123456789")?.p_email).toBeUndefined();
  });
});

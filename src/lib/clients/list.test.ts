import { describe, expect, it } from "vitest";
import {
  ageOn,
  clientListHref,
  clientsCsv,
  sinceLabel,
  isBirthday,
  parseClientFilters,
} from "./list";

describe("parseClientFilters", () => {
  it("lê estado, letra, aniversários e página", () => {
    expect(
      parseClientFilters({ estado: "perdidos", letra: "b", anos: "1", p: "3" }),
    ).toEqual({
      q: "",
      inactive: false,
      status: "lost",
      letter: "B",
      birthdays: true,
      page: 3,
    });
  });
  it("ignora valores estranhos", () => {
    const f = parseClientFilters({ estado: "x", letra: "ab", p: "-4" });
    expect(f.status).toBeNull();
    expect(f.letter).toBeNull();
    expect(f.page).toBe(1);
  });
  it("inativos não têm estado", () => {
    const f = parseClientFilters({ estado: "inativos" });
    expect(f.inactive).toBe(true);
    expect(f.status).toBeNull();
  });
});

describe("clientListHref", () => {
  const f = parseClientFilters({ q: "ana", estado: "ativos", p: "2" });
  it("mantém os filtros e volta à página 1 ao mudar", () => {
    expect(clientListHref(f, { letter: "C" })).toBe(
      "/clientes?q=ana&estado=ativos&letra=C",
    );
  });
  it("tirar um filtro", () => {
    expect(clientListHref(f, { status: null, q: "" })).toBe("/clientes");
  });
  it("página", () => {
    expect(clientListHref(f, { page: 3 })).toBe(
      "/clientes?q=ana&estado=ativos&p=3",
    );
  });
});

describe("idade e aniversário", () => {
  it("conta só os anos completos", () => {
    expect(ageOn("1990-12-17", "2026-12-16")).toBe(35);
    expect(ageOn("1990-12-16", "2026-12-16")).toBe(36);
    expect(ageOn(null, "2026-12-16")).toBeNull();
  });
  it("faz anos hoje; 29 de fevereiro a 28 nos anos comuns", () => {
    expect(isBirthday("1990-12-16", "2026-12-16")).toBe(true);
    expect(isBirthday("1990-12-15", "2026-12-16")).toBe(false);
    expect(isBirthday("2000-02-29", "2027-02-28")).toBe(true);
    expect(isBirthday("2000-02-29", "2028-02-28")).toBe(false);
  });
});

describe("clientsCsv", () => {
  const row = {
    name: "Ana; Silva",
    nif: "123456789",
    legacyRef: null,
    birthDate: "1990-05-02",
    phone: "+351912345678",
    email: "ana@ex.pt",
    status: "active" as const,
    lastVisit: "01/12/2026",
    nextVisit: null,
  };
  it("separador ';' e contactos só com permissão", () => {
    const [head, line] = clientsCsv([row], false, "2026-12-16").split("\r\n");
    expect(head).not.toContain("Email");
    expect(line).toBe(
      '"Ana; Silva";123456789;;02/05/1990;36;Ativo;01/12/2026;',
    );
    expect(clientsCsv([row], true, "2026-12-16")).toContain(
      ";+351 912 345 678;ana@ex.pt;",
    );
  });
  it("não deixa o Excel ler fórmulas", () => {
    const csv = clientsCsv([{ ...row, name: "=1+1" }], false, "2026-12-16");
    expect(csv.split("\r\n")[1].startsWith("'=1+1;")).toBe(true);
  });
});

describe("sinceLabel", () => {
  it("dias, meses e anos", () => {
    expect(sinceLabel("2026-12-18", "2026-12-18")).toBe("hoje");
    expect(sinceLabel("2026-12-17", "2026-12-18")).toBe("ontem");
    expect(sinceLabel("2026-12-12", "2026-12-18")).toBe("há 6 dias");
    expect(sinceLabel("2026-09-01", "2026-12-18")).toBe("há 3 meses");
    expect(sinceLabel("2024-06-01", "2026-12-18")).toBe("há 2 anos");
  });
});

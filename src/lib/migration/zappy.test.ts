import { describe, expect, it } from "vitest";
import {
  buildImport,
  chunks,
  guessMapping,
  normalizeHeader,
  parseImportDate,
  repeatedRefs,
} from "./zappy";

const TODAY = "2026-12-17";

describe("guessMapping", () => {
  it("reconhece as colunas da lista de clientes do Zappy", () => {
    expect(
      guessMapping([
        "Nº",
        "Nome",
        "Email",
        "Telemóvel",
        "Aniv.",
        "App",
        "Idade",
        "Última Marcação (dias)",
        "Próxima Marcação (dias)",
        "Segmento",
        "NIF",
      ]),
    ).toEqual([
      "legacyRef",
      "fullName",
      "email",
      "phone",
      "birthDate",
      "ignore",
      "ignore",
      "lastVisitDays",
      "ignore",
      "ignore",
      "nif",
    ]);
  });

  it("cada campo só numa coluna", () => {
    expect(guessMapping(["Telefone", "Telemóvel"])).toEqual([
      "phone",
      "ignore",
    ]);
  });

  it("tira acentos e pontuação dos cabeçalhos", () => {
    expect(normalizeHeader("  Nº  Contribuinte: ")).toBe("n contribuinte");
  });
});

describe("parseImportDate", () => {
  it("aceita datas portuguesas, ISO e do Excel", () => {
    expect(parseImportDate("02/05/1980", TODAY)).toBe("1980-05-02");
    expect(parseImportDate("2-5-1980", TODAY)).toBe("1980-05-02");
    expect(parseImportDate("1980-05-02", TODAY)).toBe("1980-05-02");
    expect(parseImportDate("1980-05-02 00:00:00", TODAY)).toBe("1980-05-02");
    expect(parseImportDate("29343", TODAY)).toBe("1980-05-02");
  });

  it("ano com 2 algarismos: até ao ano atual é 20xx, depois 19xx", () => {
    expect(parseImportDate("02/05/80", TODAY)).toBe("1980-05-02");
    expect(parseImportDate("02/05/10", TODAY)).toBe("2010-05-02");
  });

  it("só dia e mês, ou datas impossíveis", () => {
    expect(parseImportDate("02/05", TODAY)).toBe("partial");
    expect(parseImportDate("31/02/1980", TODAY)).toBeNull();
    expect(parseImportDate("amanhã", TODAY)).toBeNull();
  });
});

describe("buildImport", () => {
  const header = [
    "Nº",
    "Nome",
    "Email",
    "Telemóvel",
    "Aniv.",
    "Última Marcação (dias)",
    "Morada",
    "Código Postal",
    "Sexo",
  ];
  const mapping = guessMapping(header);
  mapping[6] = "billingAddress";

  it("valida e normaliza cada linha", () => {
    const p = buildImport(
      [
        header,
        [
          "101",
          "  Ana   Silva ",
          "ANA@Mail.pt",
          "912 345 678",
          "02/05/1980",
          "30",
          "Rua A",
          "3840-123 Vagos",
          "F",
        ],
      ],
      mapping,
      "2026-12-15",
      TODAY,
    );
    expect(p.problems).toEqual([]);
    expect(p.rows).toEqual([
      {
        full_name: "Ana Silva",
        phone_e164: "+351912345678",
        phone_alt_e164: null,
        email: "ana@mail.pt",
        nif: null,
        birth_date: "1980-05-02",
        legacy_ref: "101",
        billing_address: "Rua A",
        postal_code: "3840-123",
        city: "Vagos",
        source: null,
        sex: "female",
        profession: null,
        legacy_last_visit: "2026-11-15",
      },
    ]);
    expect(p.lines).toEqual([2]);
  });

  it("campo inválido fica vazio e aparece nos problemas; sem nome não entra", () => {
    const p = buildImport(
      [
        header,
        ["102", "Bruno Costa", "bruno@", "12345", "02/05", "—", "", "", "X"],
        ["103", "", "c@mail.pt", "", "", "", "", "", ""],
      ],
      mapping,
      TODAY,
      TODAY,
    );
    expect(p.rows).toHaveLength(1);
    expect(p.rows[0]).toMatchObject({
      full_name: "Bruno Costa",
      email: null,
      phone_e164: null,
      birth_date: null,
      sex: null,
    });
    expect(p.rejected).toBe(1);
    expect(
      p.problems.map((x) => [x.line, x.field, Boolean(x.rejected)]),
    ).toEqual([
      [2, "birthDate", false],
      [2, "sex", false],
      [2, "phone", false],
      [2, "email", false],
      [3, "fullName", true],
    ]);
  });

  it("mostra duplicados sem os juntar", () => {
    const p = buildImport(
      [
        header,
        ["1", "Mãe Lopes", "fam@mail.pt", "912345678", "", "", "", "", ""],
        ["2", "Filho Lopes", "fam@mail.pt", "912 345 678", "", "", "", "", ""],
        ["3", "Outra Pessoa", "", "", "", "", "", "", ""],
      ],
      mapping,
      TODAY,
      TODAY,
    );
    expect(p.rows).toHaveLength(3);
    expect(p.duplicates).toEqual([
      { kind: "phone", lines: [2, 3] },
      { kind: "email", lines: [2, 3] },
    ]);
  });

  it("números do Excel com casas decimais", () => {
    const p = buildImport(
      [
        ["Nº", "Nome", "NIF"],
        ["7.0", "Rita Reis", "123456789.0"],
      ],
      guessMapping(["Nº", "Nome", "NIF"]),
      TODAY,
      TODAY,
    );
    expect(p.rows[0]).toMatchObject({ legacy_ref: "7", nif: "123456789" });
  });
});

describe("repeatedRefs e chunks", () => {
  it("n.º do Zappy repetido no ficheiro", () => {
    const row = { legacy_ref: "1" } as Parameters<
      typeof repeatedRefs
    >[0][number];
    expect([...repeatedRefs([row, row, { ...row, legacy_ref: "2" }])]).toEqual([
      "1",
    ]);
  });

  it("divide em bocados", () => {
    expect(chunks([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });
});

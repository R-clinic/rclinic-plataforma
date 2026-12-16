import { describe, expect, it } from "vitest";
import {
  ageOn,
  clientFormFromRow,
  emptyClientForm,
  normalizePostalCode,
  parseClientForm,
} from "./form";

const TODAY = "2026-11-25";
const base = () => ({ ...emptyClientForm(), fullName: "Maria  da Silva " });

describe("parseClientForm", () => {
  it("só o nome é obrigatório; o resto fica null", () => {
    const r = parseClientForm(base(), TODAY);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.row.full_name).toBe("Maria da Silva");
    expect(r.row.phone_e164).toBeNull();
    expect(r.row.city).toBeNull();
  });

  it("sem nome dá erro", () => {
    const r = parseClientForm({ ...base(), fullName: " " }, TODAY);
    expect(r).toEqual({
      ok: false,
      errors: { fullName: "Escreve o nome completo." },
    });
  });

  it("normaliza telemóvel, email, NIF e código postal", () => {
    const r = parseClientForm(
      {
        ...base(),
        phone: "912 345 678",
        phoneAlt: "+44 20 7946 0958",
        email: " Maria@Exemplo.PT ",
        nif: "PT 123 456 789",
        postalCode: "3840123",
      },
      TODAY,
    );
    expect(r.ok && r.row).toMatchObject({
      phone_e164: "+351912345678",
      phone_alt_e164: "+442079460958",
      email: "maria@exemplo.pt",
      nif: "123456789",
      postal_code: "3840-123",
    });
  });

  it("sexo e profissão", () => {
    const r = parseClientForm(
      { ...base(), sex: "female", profession: "  Professora  primária " },
      TODAY,
    );
    expect(r.ok && r.row).toMatchObject({
      sex: "female",
      profession: "Professora primária",
    });
    const bad = parseClientForm({ ...base(), sex: "x" }, TODAY);
    expect(bad.ok ? null : bad.errors.sex).toBe("Escolhe uma opção da lista.");
  });

  it("junta todos os erros de uma vez", () => {
    const r = parseClientForm(
      {
        ...base(),
        phone: "123",
        email: "sem-arroba",
        nif: "123456780",
        postalCode: "38-40",
        preferredStaffId: "x",
      },
      TODAY,
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.errors).sort()).toEqual(
      ["email", "nif", "phone", "postalCode", "preferredStaffId"].sort(),
    );
  });

  it("data de nascimento: não aceita futuro nem datas impossíveis", () => {
    const bad = (birthDate: string) => {
      const r = parseClientForm({ ...base(), birthDate }, TODAY);
      return r.ok ? null : r.errors.birthDate;
    };
    expect(bad("2026-11-26")).toBe("A data não pode ser no futuro.");
    expect(bad("2025-02-30")).toBe("Data inválida.");
    expect(bad("1899-12-31")).toBe("Data demasiado antiga.");
    expect(bad("1981-02-29")).toBe("Data inválida.");
    expect(bad("1980-02-29")).toBeNull(); // ano bissexto
    expect(bad("1980-02-28")).toBeNull();
    expect(bad(TODAY)).toBeNull();
  });

  it("limita o tamanho das notas", () => {
    const r = parseClientForm(
      { ...base(), agendaNote: "a".repeat(301) },
      TODAY,
    );
    expect(r.ok ? null : r.errors.agendaNote).toBe("No máximo 300 caracteres.");
  });
});

describe("normalizePostalCode", () => {
  it("aceita com e sem hífen", () => {
    expect(normalizePostalCode("3840-385")).toBe("3840-385");
    expect(normalizePostalCode(" 3840 385 ")).toBe("3840-385");
    expect(normalizePostalCode("384")).toBeNull();
  });
});

describe("clientFormFromRow", () => {
  it("ida e volta sem perder dados", () => {
    const r = parseClientForm(
      { ...base(), phone: "912345678", city: "Vagos", nif: "123456789" },
      TODAY,
    );
    if (!r.ok) throw new Error("devia ser válido");
    const again = parseClientForm(clientFormFromRow(r.row), TODAY);
    expect(again).toEqual(r);
  });
});

describe("ageOn", () => {
  it("conta anos completos", () => {
    expect(ageOn("2010-11-25", TODAY)).toBe(16);
    expect(ageOn("2010-11-26", TODAY)).toBe(15);
    expect(ageOn("1980-02-29", "2026-02-28")).toBe(45);
  });
});

import { describe, expect, it } from "vitest";
import {
  bookingDays,
  parseSignUp,
  portalErrorMessage,
  type SignUpInput,
} from "./rules";

const TODAY = "2026-11-26";
const ok = (): SignUpInput => ({
  fullName: " Ana  Silva ",
  email: " Ana@Exemplo.PT ",
  phone: "912 345 678",
  birthDate: "1990-04-02",
  password: "UmaFraseSegura2026",
  confirm: "UmaFraseSegura2026",
  privacy: true,
});

describe("parseSignUp", () => {
  it("normaliza os dados", () => {
    expect(parseSignUp(ok(), TODAY)).toEqual({
      ok: true,
      fullName: "Ana Silva",
      email: "ana@exemplo.pt",
      phone: "+351912345678",
      birthDate: "1990-04-02",
      password: "UmaFraseSegura2026",
    });
  });

  it("exige 16 anos feitos", () => {
    const r = (birthDate: string) => {
      const p = parseSignUp({ ...ok(), birthDate }, TODAY);
      return p.ok ? null : p.errors.birthDate;
    };
    expect(r("2010-11-26")).toBeNull(); // faz 16 hoje
    expect(r("2010-11-27")).toBe(
      "É preciso ter pelo menos 16 anos para criar conta.",
    );
    expect(r("2027-01-01")).toBe("Escolha a sua data de nascimento.");
  });

  it("palavra-passe, confirmação e aceitação", () => {
    const p = parseSignUp(
      { ...ok(), password: "curta", confirm: "curta", privacy: false },
      TODAY,
    );
    expect(p.ok).toBe(false);
    if (p.ok) return;
    expect(p.errors.passwordProblems).toContain("Falta uma letra maiúscula.");
    expect(p.errors.privacy).toBeTruthy();
    const q = parseSignUp({ ...ok(), confirm: "OutraFrase2026xx" }, TODAY);
    expect(q.ok ? null : q.errors.confirm).toBe(
      "As duas palavras-passe não são iguais.",
    );
  });

  it("telemóvel obrigatório e válido", () => {
    expect(parseSignUp({ ...ok(), phone: "" }, TODAY).ok).toBe(false);
    expect(parseSignUp({ ...ok(), phone: "123" }, TODAY).ok).toBe(false);
  });
});

describe("portalErrorMessage", () => {
  it("mostra as mensagens do portal e esconde o resto", () => {
    expect(
      portalErrorMessage({ hint: "too_late", message: "Falta pouco tempo." }),
    ).toBe("Falta pouco tempo.");
    expect(
      portalErrorMessage({ code: "XX000", message: "detalhe interno" }),
    ).toBe(
      "Não foi possível concluir. Tente outra vez ou ligue para a clínica.",
    );
    expect(portalErrorMessage({ code: "23P01" })).toBe(
      "Essa hora já não está livre. Escolha outra.",
    );
  });
});

describe("bookingDays", () => {
  it("de hoje até ao limite", () => {
    const d = bookingDays(TODAY, 60);
    expect(d).toHaveLength(61);
    expect(d[0]).toBe(TODAY);
    expect(d.at(-1)).toBe("2027-01-25");
  });
});

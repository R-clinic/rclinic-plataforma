import { describe, expect, it } from "vitest";
import { agendaError } from "./errors";

describe("agendaError", () => {
  it("conflitos", () => {
    expect(agendaError({ code: "23P01", hint: "conflict_staff" })).toEqual({
      kind: "conflict_staff",
      message: "O profissional já tem uma marcação a essa hora.",
    });
    expect(agendaError({ code: "23P01", hint: "conflict_resource" }).kind).toBe(
      "conflict_resource",
    );
    // Conflito apanhado pela regra de exclusão (sem hint) = profissional
    expect(agendaError({ code: "23P01" }).kind).toBe("conflict_staff");
  });

  it("regras", () => {
    expect(agendaError({ code: "23514", hint: "outside_hours" })).toEqual({
      kind: "rule",
      message: "Fora do horário de trabalho do profissional.",
    });
    expect(
      agendaError({ code: "23514", hint: "clinic_closed" }).message,
    ).toMatch(/fechada/);
  });

  it("permissões", () => {
    expect(agendaError({ code: "42501" }).kind).toBe("forbidden");
    expect(
      agendaError({ code: "42501", hint: "outside_hours_forbidden" }).message,
    ).toMatch(/fora do horário/);
  });

  it("erros desconhecidos não mostram detalhes técnicos", () => {
    const e = agendaError({
      code: "XX000",
      message: "internal error at line 3",
    });
    expect(e.kind).toBe("unknown");
    expect(e.message).not.toMatch(/internal/);
  });
  it("tempo bloqueado: aviso próprio, mas pode marcar-se na mesma", () => {
    const e = agendaError({ code: "23P01", hint: "conflict_block" });
    expect(e.kind).toBe("conflict_staff");
    expect(e.message).toContain("bloqueado");
  });
});

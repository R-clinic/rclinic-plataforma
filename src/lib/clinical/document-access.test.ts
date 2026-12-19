import { describe, expect, it } from "vitest";
import {
  documentBlockText,
  documentRoute,
  type AppointmentDocumentAccess,
} from "./document-access";

const base: AppointmentDocumentAccess = {
  clinicalAccess: false,
  follows: false,
  permission: false,
  appointmentDiscipline: "physio",
  myDisciplines: [],
};

describe("documentRoute", () => {
  it("quem acompanha e é da especialidade vai para a ficha clínica", () => {
    const a = {
      ...base,
      clinicalAccess: true,
      follows: true,
      myDisciplines: ["nutrition", "physio"],
    };
    expect(documentRoute("unfitness", a)).toEqual({
      route: "record",
      discipline: "physio",
    });
    expect(documentRoute("session_request", a)).toEqual({
      route: "record",
      discipline: "physio",
    });
    expect(
      documentRoute("unfitness", { ...a, appointmentDiscipline: "speech" }),
    ).toEqual({ route: "record", discipline: "nutrition" });
  });

  it("administrador e receção emitem sempre, sem motivo, pela marcação", () => {
    const a = { ...base, permission: true };
    expect(documentRoute("unfitness", a)).toEqual({
      route: "appointment",
      needsReason: false,
    });
    expect(documentRoute("session_request", a)).toEqual({
      route: "appointment",
      needsReason: false,
    });
    // Administrador que também é fisioterapeuta mas não acompanha: pela marcação.
    expect(
      documentRoute("unfitness", {
        ...a,
        clinicalAccess: true,
        myDisciplines: ["physio"],
      }),
    ).toEqual({ route: "appointment", needsReason: false });
  });

  it("outro profissional emite com motivo", () => {
    expect(
      documentRoute("unfitness", {
        ...base,
        clinicalAccess: true,
        myDisciplines: ["physio"],
      }),
    ).toEqual({ route: "appointment", needsReason: true });
  });

  it("quem acompanha mas não é de Fisioterapia faz o pedido pela marcação, sem motivo", () => {
    expect(
      documentRoute("session_request", {
        ...base,
        clinicalAccess: true,
        follows: true,
        myDisciplines: ["nutrition"],
      }),
    ).toEqual({ route: "appointment", needsReason: false });
  });

  it("pedido de sessões só em marcações de Fisioterapia", () => {
    expect(
      documentRoute("session_request", {
        ...base,
        permission: true,
        appointmentDiscipline: "nutrition",
      }),
    ).toEqual({ route: "blocked", reason: "not_physio" });
  });

  it("sem fichas clínicas nem permissão não emite", () => {
    expect(documentRoute("unfitness", base)).toEqual({
      route: "blocked",
      reason: "not_allowed",
    });
  });

  it("textos", () => {
    expect(documentBlockText("session_request", "not_physio")).toBe(
      "O pedido de sessões é só das marcações de Fisioterapia.",
    );
    expect(documentBlockText("unfitness", "not_allowed")).toMatch(/inaptidão/);
  });
});

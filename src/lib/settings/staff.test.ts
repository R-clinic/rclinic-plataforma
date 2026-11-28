import { describe, expect, it } from "vitest";
import {
  defaultDisplayName,
  parseStaffForm,
  type StaffFormInput,
} from "./staff";

const known = {
  roles: ["admin", "clinician"],
  disciplines: ["physio", "pilates"],
};
const base = (): StaffFormInput => ({
  fullName: " Ana  Maria Costa ",
  displayName: "",
  email: " Ana@Rclinic.PT ",
  roleId: "clinician",
  color: "#1F5FA8",
  disciplines: ["physio", "physio"],
  isActive: true,
  hasAgenda: true,
  onlineBooking: true,
  agendaSort: " 3 ",
  professionalId: " 12345 ",
});

describe("defaultDisplayName", () => {
  it("primeiro e último nome", () => {
    expect(defaultDisplayName("Ana Maria Costa")).toBe("Ana Costa");
    expect(defaultDisplayName("Rodrigo")).toBe("Rodrigo");
    expect(defaultDisplayName("  ")).toBe("");
  });
});

describe("parseStaffForm", () => {
  it("normaliza e preenche o nome curto", () => {
    const r = parseStaffForm(base(), known);
    expect(r).toEqual({
      ok: true,
      disciplines: ["physio"],
      row: {
        full_name: "Ana Maria Costa",
        display_name: "Ana Costa",
        email: "ana@rclinic.pt",
        role_id: "clinician",
        calendar_color: "#1f5fa8",
        is_active: true,
        has_agenda: true,
        online_booking: true,
        agenda_sort: 3,
        professional_id: "12345",
      },
    });
  });

  it("sem agenda própria não aceita marcações online", () => {
    const r = parseStaffForm(
      { ...base(), hasAgenda: false, agendaSort: "" },
      known,
    );
    expect(r.ok && r.row.online_booking).toBe(false);
    expect(r.ok && r.row.agenda_sort).toBe(0);
  });

  it("junta os erros", () => {
    const r = parseStaffForm(
      {
        ...base(),
        fullName: "",
        email: "x",
        roleId: "boss",
        color: "#ffffaa",
        disciplines: ["magic"],
        agendaSort: "1.5",
      },
      known,
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.errors).sort()).toEqual(
      [
        "agendaSort",
        "color",
        "disciplines",
        "email",
        "fullName",
        "roleId",
      ].sort(),
    );
  });
});

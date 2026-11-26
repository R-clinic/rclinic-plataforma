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
      },
    });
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
      },
      known,
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.errors).sort()).toEqual(
      ["color", "disciplines", "email", "fullName", "roleId"].sort(),
    );
  });
});

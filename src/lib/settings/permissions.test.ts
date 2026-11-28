import { describe, expect, it } from "vitest";
import { groupPermissions, overridesFrom } from "./permissions";

describe("groupPermissions", () => {
  it("agrupa por área e junta as desconhecidas em Outras", () => {
    const g = groupPermissions([
      { code: "agenda.view_all", description: "x" },
      { code: "clients.contacts", description: "y" },
      { code: "novo.coisa", description: "Coisa nova" },
    ]);
    expect(g.map((x) => x.title)).toEqual(["Agenda", "Clientes", "Outras"]);
    expect(g[2].items).toEqual([{ code: "novo.coisa", label: "Coisa nova" }]);
  });
});

describe("overridesFrom", () => {
  it("só guarda o que difere do nível", () => {
    expect(
      overridesFrom(
        {
          "agenda.view_all": true,
          "clients.view": true,
          "clients.contacts": false,
        },
        ["clients.view", "clients.contacts"],
      ),
    ).toEqual({ "agenda.view_all": true, "clients.contacts": false });
  });
});

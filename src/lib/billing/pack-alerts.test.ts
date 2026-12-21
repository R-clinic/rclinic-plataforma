import { describe, expect, it } from "vitest";
import {
  packAlertsByClient,
  packAlertText,
  portalPackNotice,
} from "./pack-alerts";

const today = "2026-12-19";
const pack = (o: Partial<Parameters<typeof packAlertText>[0]> = {}) => ({
  name: "Pack 10",
  sessionsTotal: 10,
  remaining: 5,
  expiresOn: null,
  ...o,
});

describe("aviso de pack a acabar", () => {
  it("poucas sessões por marcar", () => {
    expect(packAlertText(pack({ remaining: 2 }), today)).toBe(
      "Pack 10: restam 2 sessões por marcar",
    );
    expect(packAlertText(pack({ remaining: 1 }), today)).toBe(
      "Pack 10: resta 1 sessão por marcar",
    );
    expect(packAlertText(pack({ remaining: 3 }), today)).toBe("");
  });
  it("prazo perto do fim (15 dias)", () => {
    expect(packAlertText(pack({ expiresOn: "2026-12-29" }), today)).toBe(
      "Pack 10: acaba a 29/12/2026 (faltam 10 dias)",
    );
    expect(packAlertText(pack({ expiresOn: "2026-12-20" }), today)).toBe(
      "Pack 10: acaba amanhã",
    );
    expect(packAlertText(pack({ expiresOn: "2027-01-03" }), today)).toBe(
      "Pack 10: acaba a 03/01/2027 (faltam 15 dias)",
    );
    expect(packAlertText(pack({ expiresOn: "2027-01-05" }), today)).toBe("");
  });
  it("as duas coisas e pack todo usado", () => {
    expect(
      packAlertText(pack({ remaining: 1, expiresOn: "2026-12-19" }), today),
    ).toBe("Pack 10: resta 1 sessão por marcar e acaba hoje");
    expect(
      packAlertText(pack({ remaining: 0, expiresOn: "2026-12-20" }), today),
    ).toBe("Pack 10: todas as sessões já usadas");
  });
  it("agrupa por cliente", () => {
    const m = packAlertsByClient(
      [
        {
          client_id: "a",
          name: "P1",
          sessions_total: 5,
          remaining: 2,
          expires_on: null,
        },
        {
          client_id: "a",
          name: "P2",
          sessions_total: 5,
          remaining: 5,
          expires_on: null,
        },
      ],
      today,
    );
    expect(m.get("a")).toEqual(["P1: restam 2 sessões por marcar"]);
  });
  it("texto da área de cliente", () => {
    expect(portalPackNotice(pack({ remaining: 0 }), today)).toBe(
      "Já usou todas as sessões. Fale connosco para renovar.",
    );
    expect(portalPackNotice(pack({ remaining: 2 }), today)).toBe(
      "Está quase a acabar. Fale connosco para renovar.",
    );
    expect(portalPackNotice(pack({ expiresOn: "2026-12-29" }), today)).toBe(
      "O prazo acaba a 29/12/2026: marque as sessões que faltam.",
    );
    expect(portalPackNotice(pack(), today)).toBe("");
  });
});

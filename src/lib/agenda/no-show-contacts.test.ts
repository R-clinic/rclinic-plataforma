import { describe, expect, it } from "vitest";
import {
  attemptsText,
  closesFollowup,
  contactState,
  followupWhat,
  isContactOutcome,
  nextBookingText,
  recordText,
  relativeDay,
} from "./no-show-contacts";

// 22/12/2026 15:00 em Lisboa (inverno: UTC+0).
const now = new Date("2026-12-22T15:00:00Z");

describe("lista Contactar", () => {
  it("dias relativos", () => {
    expect(relativeDay("2026-12-22T09:00:00Z", now)).toBe("hoje");
    expect(relativeDay("2026-12-21T09:00:00Z", now)).toBe("ontem");
    expect(relativeDay("2026-12-23T09:00:00Z", now)).toBe("amanhã");
    expect(relativeDay("2026-12-18T09:00:00Z", now)).toBe("a 18/12");
  });

  it("o que aconteceu", () => {
    expect(followupWhat("no_show", "2026-12-21T10:00:00Z", now)).toBe(
      "Faltou ontem às 10:00",
    );
    expect(followupWhat("cancelled_late", "2026-12-18T09:30:00Z", now)).toBe(
      "Desmarcou tarde (consulta a 18/12 às 09:30)",
    );
  });

  it("tentativas e próxima marcação", () => {
    expect(attemptsText(0, null, null, now)).toBe("");
    expect(attemptsText(2, "2026-12-22T14:20:00Z", "Ana", now)).toBe(
      "Não atendeu 2 vezes · última por Ana hoje às 14:20",
    );
    expect(nextBookingText(null, now)).toBe("");
    expect(nextBookingText("2026-12-29T10:00:00Z", now)).toBe(
      "Já tem marcação a 29/12 às 10:00",
    );
  });

  it("só «Não atendeu» deixa na lista", () => {
    expect(closesFollowup("no_answer")).toBe(false);
    expect(closesFollowup("called")).toBe(true);
    expect(isContactOutcome("rebooked")).toBe(true);
    expect(isContactOutcome("x")).toBe(false);
  });

  it("estado na janela da marcação", () => {
    const start = "2026-12-21T10:00:00Z";
    expect(contactState("completed", start, [], now)).toMatchObject({
      applies: false,
      open: false,
    });
    expect(contactState("no_show", start, [], now).open).toBe(true);
    const tried = [
      {
        outcome: "no_answer" as const,
        createdAt: "2026-12-22T09:00:00Z",
        createdBy: "Ana",
      },
    ];
    expect(contactState("no_show", start, tried, now).open).toBe(true);
    const done = [
      ...tried,
      {
        outcome: "called" as const,
        createdAt: "2026-12-22T11:00:00Z",
        createdBy: "Ana",
      },
    ];
    const s = contactState("no_show", start, done, now);
    expect(s.open).toBe(false);
    expect(recordText(s.done!, now)).toBe(
      "Contactado por telefone · Ana, hoje às 11:00",
    );
    // Mais de 7 dias depois já não pede contacto.
    expect(contactState("no_show", "2026-12-10T10:00:00Z", [], now).open).toBe(
      false,
    );
  });
});

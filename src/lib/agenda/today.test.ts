import { describe, expect, it } from "vitest";
import { birthdayText, buildToday, type TodayAppointment } from "./today";

const base: TodayAppointment = {
  id: "a1",
  startsAt: "2026-12-21T09:00:00Z",
  endsAt: "2026-12-21T09:45:00Z",
  status: "confirmed",
  clientId: "c1",
  clientName: "Ana",
  staffName: "Rita",
  staffColor: "#000",
  serviceName: "Fisioterapia",
  confirmedByClient: false,
};
const empty = {
  debts: new Map<string, number>(),
  questionnairePending: new Set<string>(),
  packAlerts: new Map<string, string[]>(),
  attendance: new Map<string, string>(),
};

describe("buildToday", () => {
  it("tira as canceladas e ordena por hora", () => {
    const { rows } = buildToday(
      [
        { ...base, id: "a2", startsAt: "2026-12-21T11:00:00Z" },
        { ...base, id: "a3", status: "cancelled_late" },
        base,
      ],
      empty,
    );
    expect(rows.map((r) => r.id)).toEqual(["a1", "a2"]);
    expect(rows[0].statusLabel).toBe("Confirmada");
  });

  it("junta dívida, questionário, packs e faltas", () => {
    const { rows, summary } = buildToday(
      [
        { ...base, confirmedByClient: true },
        { ...base, id: "a2", startsAt: "2026-12-21T10:00:00Z" },
        {
          ...base,
          id: "a3",
          clientId: "c2",
          clientName: "Bruno",
          status: "arrived",
        },
      ],
      {
        debts: new Map([["c1", 4500]]),
        questionnairePending: new Set(["a2", "a3"]),
        packAlerts: new Map([["c1", ["Pack 10: resta 1 sessão"]]]),
        attendance: new Map([["c2", "Faltou 2 vezes"]]),
      },
    );
    const by = (id: string) => rows.find((r) => r.id === id)!;
    // Mesma hora: por nome.
    expect(rows.map((r) => r.id)).toEqual(["a1", "a3", "a2"]);
    expect(by("a1").debtCents).toBe(4500);
    expect(by("a2").questionnairePending).toBe(true);
    expect(by("a3").attendance).toBe("Faltou 2 vezes");
    expect(by("a3").done).toBe(true);
    expect(summary).toEqual({
      appointments: 3,
      toArrive: 2,
      confirmed: 1,
      withDebt: 1, // a mesma cliente com duas marcações conta uma vez
      questionnaires: 1, // a de quem já chegou não conta
      packs: 1,
    });
  });
});

describe("birthdayText", () => {
  it("mostra a idade quando há", () => {
    expect(birthdayText(40)).toBe("Faz 40 anos");
    expect(birthdayText(null)).toBe("Faz anos");
  });
});

import { describe, expect, it } from "vitest";
import {
  DEFAULT_DEADLINES,
  deadlineText,
  entryState,
  parseDeadlines,
  parseWaitlistInput,
  serviceFor,
  slotCandidates,
  sortEntries,
  staffFits,
  type WaitlistEntry,
} from "./waitlist";

const STAFF_A = "11111111-1111-4111-8111-111111111111";
const STAFF_B = "22222222-2222-4222-8222-222222222222";
const SVC_FISIO = "33333333-3333-4333-8333-333333333333";
const SVC_FISIO2 = "44444444-4444-4444-8444-444444444444";
const SVC_PSI = "55555555-5555-4555-8555-555555555555";
const CLIENT = "66666666-6666-4666-8666-666666666666";

const catalog = {
  services: [
    { id: SVC_FISIO, disciplineId: "physio" },
    { id: SVC_FISIO2, disciplineId: "physio" },
    { id: SVC_PSI, disciplineId: "psych" },
  ],
  staffServices: { [STAFF_A]: [SVC_FISIO2], [STAFF_B]: [SVC_PSI] },
};

function entry(p: Partial<WaitlistEntry> & { id: string }): WaitlistEntry {
  return {
    clientId: CLIENT,
    clientName: "Ana",
    clientPhone: null,
    disciplineId: "physio",
    disciplineName: "Fisioterapia",
    serviceId: null,
    serviceName: null,
    staffIds: [],
    urgency: "normal",
    note: null,
    remindOn: null,
    createdAt: "2026-12-01T10:00:00Z",
    ...p,
  };
}

describe("prazos da lista de espera", () => {
  it("conta o prazo a partir do dia em que entrou", () => {
    const s = entryState(
      entry({ id: "1", urgency: "very_urgent" }),
      DEFAULT_DEADLINES,
      "2026-12-04",
    );
    expect(s.deadline).toBe("2026-12-03");
    expect(s.daysLeft).toBe(-1);
    expect(s.overdue).toBe(true);
    expect(s.waited).toBe(3);
    expect(deadlineText(s)).toBe("Prazo passou há 1 dia");
  });

  it("pouco urgente não tem prazo; o lembrete chama a atenção", () => {
    const s = entryState(
      entry({ id: "1", urgency: "low", remindOn: "2026-12-04" }),
      DEFAULT_DEADLINES,
      "2026-12-04",
    );
    expect(s.deadline).toBeNull();
    expect(deadlineText(s)).toBe("Sem prazo");
    expect(s.remindDue).toBe(true);
    expect(s.attention).toBe(true);
  });

  it("prazo hoje e dias que faltam", () => {
    const today = entryState(
      entry({ id: "1", urgency: "urgent", createdAt: "2026-11-27T10:00:00Z" }),
      DEFAULT_DEADLINES,
      "2026-12-04",
    );
    expect(deadlineText(today)).toBe("Prazo hoje");
    expect(today.attention).toBe(true);
    const later = entryState(
      entry({ id: "2" }),
      DEFAULT_DEADLINES,
      "2026-12-04",
    );
    expect(deadlineText(later)).toBe("Faltam 18 dias");
    expect(later.attention).toBe(false);
  });
});

describe("ordem da lista", () => {
  it("atenção primeiro, depois urgência, prazo e antiguidade", () => {
    const list = sortEntries(
      [
        entry({ id: "low", urgency: "low" }),
        entry({ id: "urgent", urgency: "urgent" }),
        entry({ id: "normal-old", createdAt: "2026-11-01T10:00:00Z" }),
        entry({ id: "normal-new" }),
        entry({ id: "remind", urgency: "low", remindOn: "2026-12-02" }),
      ],
      DEFAULT_DEADLINES,
      "2026-12-04",
    );
    expect(list.map((e) => e.id)).toEqual([
      "normal-old", // prazo passou
      "remind",
      "urgent",
      "normal-new",
      "low",
    ]);
  });
});

describe("quem chamar para uma vaga", () => {
  it("serviço pedido, especialidade e profissional preferido", () => {
    expect(staffFits(entry({ id: "1" }), STAFF_A, catalog)).toBe(true);
    expect(staffFits(entry({ id: "1" }), STAFF_B, catalog)).toBe(false);
    expect(
      staffFits(entry({ id: "1", serviceId: SVC_FISIO }), STAFF_A, catalog),
    ).toBe(false);
    expect(
      staffFits(entry({ id: "1", staffIds: [STAFF_B] }), STAFF_A, catalog),
    ).toBe(false);
  });

  it("escolhe o serviço que o profissional faz", () => {
    expect(serviceFor(entry({ id: "1" }), STAFF_A, catalog)).toBe(SVC_FISIO2);
    expect(serviceFor(entry({ id: "1" }), undefined, catalog)).toBe(SVC_FISIO);
    expect(
      serviceFor(entry({ id: "1", serviceId: SVC_FISIO }), STAFF_A, catalog),
    ).toBe(SVC_FISIO);
  });

  it("tira quem já tem marcação nesse dia", () => {
    const list = slotCandidates(
      [entry({ id: "1" }), entry({ id: "2", clientId: "x" })],
      {
        staffId: STAFF_A,
        dateKey: "2026-12-05",
        busyClientIds: new Set([CLIENT]),
      },
      catalog,
      DEFAULT_DEADLINES,
      "2026-12-04",
    );
    expect(list.map((e) => e.id)).toEqual(["2"]);
  });
});

describe("formulários", () => {
  it("valida a entrada", () => {
    expect(parseWaitlistInput({ urgency: "normal" })).toEqual({
      ok: false,
      message: "Escolhe o cliente.",
    });
    expect(parseWaitlistInput({ clientId: CLIENT, urgency: "normal" }).ok).toBe(
      false,
    );
    const ok = parseWaitlistInput({
      clientId: CLIENT,
      disciplineId: "physio",
      staffIds: [STAFF_A, STAFF_A],
      urgency: "urgent",
      note: "  manhãs  ",
      remindOn: "2026-12-20",
    });
    expect(ok).toEqual({
      ok: true,
      value: {
        clientId: CLIENT,
        disciplineId: "physio",
        serviceId: null,
        staffIds: [STAFF_A],
        urgency: "urgent",
        note: "manhãs",
        remindOn: "2026-12-20",
      },
    });
    expect(
      parseWaitlistInput({
        clientId: CLIENT,
        disciplineId: "physio",
        urgency: "já",
      }).ok,
    ).toBe(false);
  });

  it("prazos: números de 1 a 365; pouco urgente pode ficar sem prazo", () => {
    expect(
      parseDeadlines({ very_urgent: "2", urgent: "7", normal: "21", low: "" }),
    ).toEqual({ ok: true, value: DEFAULT_DEADLINES });
    expect(
      parseDeadlines({ very_urgent: "0", urgent: "7", normal: "21", low: "" })
        .ok,
    ).toBe(false);
    expect(
      parseDeadlines({ very_urgent: "2", urgent: "7", normal: "", low: "" }).ok,
    ).toBe(false);
  });
});

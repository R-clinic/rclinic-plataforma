import { describe, expect, it } from "vitest";
import {
  bookingTimes,
  chainStarts,
  endTimeLabel,
  hoursCheck,
  isTime,
  parseBookingInput,
  snapMinutes,
  suggestResource,
} from "./booking";

const U1 = "11111111-1111-4111-8111-111111111111";
const U2 = "22222222-2222-4222-8222-222222222222";
const U3 = "33333333-3333-4333-8333-333333333333";

describe("parseBookingInput", () => {
  it("aceita uma marcação completa", () => {
    const r = parseBookingInput({
      clientId: U1,
      serviceId: U2,
      staffId: U3,
      resourceId: "",
      dateKey: "2026-11-26",
      time: "10:15",
      internalNote: "  trazer exames  ",
      allowOverlap: true,
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.resourceId).toBeNull();
      expect(r.value.internalNote).toBe("trazer exames");
      expect(r.value.allowOverlap).toBe(true);
      expect(r.value.allowOutsideHours).toBe(false);
      expect(r.value.discountId).toBeNull();
    }
  });

  it("explica o que falta", () => {
    const r = parseBookingInput({ dateKey: "2026-02-30", time: "25:00" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.clientId).toBe("Escolhe o cliente.");
      expect(r.errors.serviceId).toBeDefined();
      expect(r.errors.staffId).toBeDefined();
      expect(r.errors.dateKey).toBe("Escolhe o dia.");
      expect(r.errors.time).toBe("Escolhe a hora.");
    }
  });

  it("só aceita sobreposição quando é mesmo true", () => {
    const r = parseBookingInput({
      clientId: U1,
      serviceId: U2,
      staffId: U3,
      dateKey: "2026-11-26",
      time: "10:00",
      allowOverlap: "true",
    });
    expect(r.ok && r.value.allowOverlap).toBe(false);
  });
});

describe("tempos", () => {
  it("calcula início e fim na hora de Lisboa (verão e inverno)", () => {
    expect(bookingTimes("2027-01-11", "10:00", 45)).toEqual({
      startsAt: "2027-01-11T10:00:00.000Z",
      endsAt: "2027-01-11T10:45:00.000Z",
    });
    expect(bookingTimes("2027-07-01", "10:00", 60).startsAt).toBe(
      "2027-07-01T09:00:00.000Z",
    );
  });

  it("hora de fim para mostrar", () => {
    expect(endTimeLabel("09:30", 45)).toBe("10:15");
    expect(endTimeLabel("23:30", 60)).toBe("00:30");
    expect(endTimeLabel("xx", 45)).toBe("");
  });

  it("isTime", () => {
    expect(isTime("08:05")).toBe(true);
    expect(isTime("8:05")).toBe(false);
    expect(isTime("24:00")).toBe(false);
  });

  it("snapMinutes arredonda ao intervalo da grelha", () => {
    expect(snapMinutes(607, 15)).toBe(600);
    expect(snapMinutes(629, 30)).toBe(600);
    expect(snapMinutes(1439, 60)).toBe(1380);
  });
});

describe("suggestResource", () => {
  const rooms = [
    { id: "g1", autoAssign: true, sort: 1 },
    { id: "g2", autoAssign: true, sort: 2 },
    { id: "g3", autoAssign: false, sort: 3 },
  ];

  it("usa o gabinete preferido do profissional se estiver livre", () => {
    expect(
      suggestResource({ allowed: rooms, preferences: ["g2"], busy: new Set() }),
    ).toBe("g2");
  });

  it("passa à seguinte sala livre quando a preferida está ocupada", () => {
    expect(
      suggestResource({
        allowed: rooms,
        preferences: ["g2"],
        busy: new Set(["g2"]),
      }),
    ).toBe("g1");
  });

  it("nunca escolhe sozinha uma sala excluída da atribuição automática", () => {
    expect(
      suggestResource({
        allowed: rooms,
        preferences: [],
        busy: new Set(["g1", "g2"]),
      }),
    ).toBeNull();
  });

  it("uma sala preferida excluída da atribuição automática pode ser usada (escolha do profissional)", () => {
    expect(
      suggestResource({ allowed: rooms, preferences: ["g3"], busy: new Set() }),
    ).toBe("g3");
  });

  it("serviço sem salas: sem sugestão", () => {
    expect(
      suggestResource({ allowed: [], preferences: ["g1"], busy: new Set() }),
    ).toBeNull();
  });
});

describe("hoursCheck", () => {
  const hours = [
    { weekday: 1, startMin: 8 * 60, endMin: 13 * 60 },
    { weekday: 1, startMin: 14 * 60, endMin: 20 * 60 },
  ];
  it("dentro do horário", () => {
    expect(hoursCheck(hours, 1, 9 * 60, 45).inside).toBe(true);
  });
  it("passa da hora de saída ou cai na pausa", () => {
    expect(hoursCheck(hours, 1, 19 * 60 + 30, 45).inside).toBe(false);
    expect(hoursCheck(hours, 1, 12 * 60 + 30, 45).inside).toBe(false);
  });
  it("dia sem horário", () => {
    expect(hoursCheck(hours, 7, 10 * 60, 30)).toEqual({
      inside: false,
      today: [],
    });
  });
});

describe("chainStarts", () => {
  it("cada serviço começa quando o anterior acaba", () => {
    expect(chainStarts("10:00", [45, 30, 60])).toEqual([
      "10:00",
      "10:45",
      "11:15",
    ]);
  });
  it("não passa da meia-noite", () => {
    expect(chainStarts("23:00", [45, 30])).toBeNull();
    expect(chainStarts("23:00", [60])).toEqual(["23:00"]);
  });
  it("recusa horas e durações inválidas", () => {
    expect(chainStarts("25:00", [30])).toBeNull();
    expect(chainStarts("10:00", [0])).toBeNull();
  });
});

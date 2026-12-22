import { describe, expect, it } from "vitest";
import {
  parseSingleSession,
  readSlotPreset,
  singleFromSlot,
  slotLinks,
  slotMinute,
  templateFromSlot,
} from "./slot";
import type { TemplateInput } from "./forms";

const S1 = "11111111-1111-4111-8111-111111111111";
const S2 = "22222222-2222-4222-8222-222222222222";
const I1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const I2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const R1 = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const R2 = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

const options = {
  services: [
    { id: S1, durationMin: 50, staff: [{ id: I1 }] },
    { id: S2, durationMin: 45, staff: [{ id: I2 }] },
  ],
  rooms: [
    { id: R1, capacity: 8 },
    { id: R2, capacity: 4 },
  ],
};

const blank: TemplateInput = {
  name: "",
  serviceId: S1,
  staffId: I1,
  resourceId: "",
  weekday: "1",
  startTime: "18:00",
  durationMin: "50",
  capacity: "",
  opensDaysBefore: "",
  startsOn: "2026-12-22",
  endsOn: "",
  isActive: true,
};

describe("slotMinute", () => {
  it("arredonda aos 15 minutos de baixo", () => {
    // 8:00 + 100 px / 1.1 px/min ≈ 90,9 min → 9:30
    expect(slotMinute(100, 480, 1200, 1.1)).toBe(570);
    expect(slotMinute(0, 480, 1200, 1.1)).toBe(480);
  });
  it("fica dentro das horas visíveis", () => {
    expect(slotMinute(-20, 480, 1200, 1.1)).toBe(480);
    expect(slotMinute(99999, 480, 1200, 1.1)).toBe(1185);
  });
});

describe("slotLinks", () => {
  it("semana: só dia e hora", () => {
    const l = slotLinks({
      day: "2026-12-28",
      minute: 1080,
      mode: "week",
      columnKey: "2026-12-28",
    });
    expect(l.template).toBe("/aulas/turmas?nova=1&dia=2026-12-28&hora=18%3A00");
    expect(l.single).toBe("/aulas/nova?dia=2026-12-28&hora=18%3A00");
  });
  it("dia por instrutor ou por estúdio leva a coluna", () => {
    expect(
      slotLinks({
        day: "2026-12-28",
        minute: 600,
        mode: "staff",
        columnKey: I2,
      }).single,
    ).toContain(`instrutor=${I2}`);
    expect(
      slotLinks({ day: "2026-12-28", minute: 600, mode: "room", columnKey: R2 })
        .single,
    ).toContain(`sala=${R2}`);
    expect(
      slotLinks({
        day: "2026-12-28",
        minute: 600,
        mode: "room",
        columnKey: "-",
      }).single,
    ).not.toContain("sala");
  });
});

describe("readSlotPreset", () => {
  it("ignora o que for inválido", () => {
    expect(
      readSlotPreset({
        dia: "2026-13-40",
        hora: "25:00",
        instrutor: "x",
        sala: ["a"],
      }),
    ).toEqual({
      day: null,
      time: null,
      staffId: null,
      roomId: null,
    });
    expect(
      readSlotPreset({
        dia: "2026-12-28",
        hora: "09:15",
        instrutor: I1,
        sala: R1,
      }),
    ).toEqual({
      day: "2026-12-28",
      time: "09:15",
      staffId: I1,
      roomId: R1,
    });
  });
});

describe("templateFromSlot", () => {
  it("preenche dia da semana, hora, nome, instrutor e estúdio", () => {
    const t = templateFromSlot(
      blank,
      { day: "2026-12-30", time: "18:00", staffId: I2, roomId: R2 },
      options,
      "2026-12-22",
    );
    expect(t).toMatchObject({
      name: "Pilates quarta 18h",
      serviceId: S2,
      staffId: I2,
      resourceId: R2,
      capacity: "4",
      durationMin: "45",
      weekday: "3",
      startTime: "18:00",
      startsOn: "2026-12-30",
    });
  });
  it("dia já passado: começa hoje; hora com minutos no nome", () => {
    const t = templateFromSlot(
      blank,
      { day: "2026-12-21", time: "09:30", staffId: null, roomId: null },
      options,
      "2026-12-22",
    );
    expect(t.startsOn).toBe("2026-12-22");
    expect(t.name).toBe("Pilates segunda 09h30");
    expect(t.staffId).toBe(I1);
    expect(t.resourceId).toBe("");
  });
});

describe("singleFromSlot e parseSingleSession", () => {
  const now = new Date("2026-12-22T12:00:00Z");
  it("preenche e valida", () => {
    const v = singleFromSlot(
      { day: "2026-12-28", time: "10:00", staffId: null, roomId: R1 },
      options,
      "2026-12-22",
    );
    expect(v).toMatchObject({
      serviceId: S1,
      staffId: I1,
      resourceId: R1,
      capacity: "8",
      durationMin: "50",
    });
    const r = parseSingleSession(v, now);
    expect(r.ok && r.args).toMatchObject({
      p_starts: "2026-12-28T10:00:00.000Z",
      p_duration: 50,
      p_capacity: 8,
    });
  });
  it("hora de verão (Lisboa = UTC+1)", () => {
    const v = {
      ...singleFromSlot(
        { day: "2027-07-05", time: "10:00", staffId: null, roomId: R1 },
        options,
        "2026-12-22",
      ),
    };
    const r = parseSingleSession(v, now);
    expect(r.ok && r.args.p_starts).toBe("2027-07-05T09:00:00.000Z");
  });
  it("recusa hora passada, sem estúdio ou lotação inválida", () => {
    const base = singleFromSlot(
      { day: "2026-12-28", time: "10:00", staffId: null, roomId: R1 },
      options,
      "2026-12-22",
    );
    expect(
      parseSingleSession({ ...base, day: "2026-12-22", time: "11:00" }, now),
    ).toEqual({
      ok: false,
      message: "Escolhe uma hora que ainda não passou.",
    });
    expect(parseSingleSession({ ...base, resourceId: "" }, now)).toMatchObject({
      message: "Escolhe o estúdio.",
    });
    expect(parseSingleSession({ ...base, capacity: "0" }, now)).toMatchObject({
      message: "Lotação entre 1 e 50.",
    });
  });
});

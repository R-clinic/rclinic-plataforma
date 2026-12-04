import { describe, expect, it } from "vitest";
import { reminderEmpty, reminderLines } from "./reminder";

describe("estado do lembrete na agenda", () => {
  it("descreve cada envio em português", () => {
    expect(
      reminderLines({
        reminders: [
          { channel: "sms", status: "sent", sentAt: "2026-12-03T18:00:00Z" },
          { channel: "email", status: "test", sentAt: null },
          { channel: "email", status: "skipped", sentAt: null },
        ],
      }),
    ).toEqual([
      "SMS enviado 03/12, 18:00",
      "Email em modo de teste (nada saiu)",
      "Email não enviado (sem contacto ou sem autorização)",
    ]);
  });

  it("sem lembrete: futuro, passado ou já sem sentido", () => {
    const now = new Date("2026-12-04T10:00:00Z");
    const base = { reminders: [], status: "confirmed" as const };
    expect(
      reminderEmpty({ ...base, startsAt: "2026-12-06T10:00:00Z" }, now),
    ).toBe("Ainda não enviado (sai na véspera)");
    expect(
      reminderEmpty({ ...base, startsAt: "2026-12-01T10:00:00Z" }, now),
    ).toBe("Não foi enviado");
    expect(
      reminderEmpty(
        { ...base, status: "completed", startsAt: "2026-12-01T10:00:00Z" },
        now,
      ),
    ).toBeNull();
  });
});

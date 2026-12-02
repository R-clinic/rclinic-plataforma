import { describe, expect, it } from "vitest";
import { parseMessageSettings, type MessageSettingsInput } from "./labels";

const base: MessageSettingsInput = {
  remindersEnabled: true,
  daysBefore: "1",
  sendTime: "10:00",
  reminderSms: true,
  reminderEmail: true,
  reminderPilates: false,
  waitlistSms: true,
  waitlistEmail: true,
  smsSender: "Rclinic",
  noticeEmail: true,
  pushClients: true,
  pushStaff: true,
  skipDisciplines: [],
  skipStaff: [],
};

describe("parseMessageSettings", () => {
  it("aceita a véspera às 10:00", () => {
    const r = parseMessageSettings(base);
    expect(r.ok && r.row.reminder_send_time).toBe("10:00");
  });
  it("hora entre as 07:00 e as 21:00", () => {
    expect(parseMessageSettings({ ...base, sendTime: "06:30" }).ok).toBe(false);
    expect(parseMessageSettings({ ...base, sendTime: "21:30" }).ok).toBe(false);
    expect(parseMessageSettings({ ...base, sendTime: "9h" }).ok).toBe(false);
    expect(parseMessageSettings({ ...base, sendTime: "12:00" }).ok).toBe(true);
  });
  it("dias de 1 a 7 e remetente simples", () => {
    expect(parseMessageSettings({ ...base, daysBefore: "0" }).ok).toBe(false);
    expect(parseMessageSettings({ ...base, smsSender: "Clínica R" }).ok).toBe(
      false,
    );
    expect(
      parseMessageSettings({ ...base, smsSender: "RclinicVagos" }).ok,
    ).toBe(false);
  });
  it("listas sem lembretes: só valores válidos, sem repetidos", () => {
    const r = parseMessageSettings({
      ...base,
      skipDisciplines: ["psychology", "psychology", "Má!"],
      skipStaff: ["00000000-0000-4000-a000-000000000002", "x"],
    });
    expect(r.ok && r.row.reminder_skip_disciplines).toEqual(["psychology"]);
    expect(r.ok && r.row.reminder_skip_staff).toEqual([
      "00000000-0000-4000-a000-000000000002",
    ]);
  });
});

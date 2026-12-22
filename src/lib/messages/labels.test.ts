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
  it("inquérito: desligado por omissão, 3 semanas, em branco = sem esse envio", () => {
    const r = parseMessageSettings(base);
    expect(r.ok && r.row.survey_enabled).toBe(false);
    const on = parseMessageSettings({
      ...base,
      surveyEnabled: true,
      surveyAfterFirst: true,
      surveyIdleDays: "21",
    });
    expect(on.ok && [on.row.survey_enabled, on.row.survey_idle_days]).toEqual([
      true,
      21,
    ]);
    const blank = parseMessageSettings({ ...base, surveyIdleDays: " " });
    expect(blank.ok && blank.row.survey_idle_days).toBe(null);
    expect(parseMessageSettings({ ...base, surveyIdleDays: "3" }).ok).toBe(
      false,
    );
    expect(parseMessageSettings({ ...base, surveyIdleDays: "abc" }).ok).toBe(
      false,
    );
  });
  it("convite para voltar: desligado por omissão, 6 meses, entre 2 e 24", () => {
    const r = parseMessageSettings(base);
    expect(r.ok && [r.row.winback_enabled, r.row.winback_months]).toEqual([
      false,
      6,
    ]);
    const on = parseMessageSettings({
      ...base,
      winbackEnabled: true,
      winbackMonths: "9",
    });
    expect(on.ok && [on.row.winback_enabled, on.row.winback_months]).toEqual([
      true,
      9,
    ]);
    expect(parseMessageSettings({ ...base, winbackMonths: "1" }).ok).toBe(
      false,
    );
    expect(parseMessageSettings({ ...base, winbackMonths: "30" }).ok).toBe(
      false,
    );
  });
  it("mensalidade por pagar: desligado por omissão, 5 dias, entre 1 e 60", () => {
    const r = parseMessageSettings(base);
    expect(
      r.ok && [r.row.pilates_overdue_enabled, r.row.pilates_overdue_days],
    ).toEqual([false, 5]);
    const on = parseMessageSettings({
      ...base,
      overdueEnabled: true,
      overdueDays: "10",
    });
    expect(
      on.ok && [on.row.pilates_overdue_enabled, on.row.pilates_overdue_days],
    ).toEqual([true, 10]);
    expect(parseMessageSettings({ ...base, overdueDays: "0" }).ok).toBe(false);
    expect(parseMessageSettings({ ...base, overdueDays: "61" }).ok).toBe(false);
  });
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

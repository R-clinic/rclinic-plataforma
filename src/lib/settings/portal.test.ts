import { describe, expect, it } from "vitest";
import { parsePortalSettings } from "./portal";

const base = {
  isOpen: true,
  cancelCutoffHours: "12",
  minLeadHours: "2",
  maxDaysAhead: "60",
  maxFutureBookings: "10",
  noShowBlock: "",
  noShowMonths: "6",
};

describe("parsePortalSettings", () => {
  it("regras do Rodrigo (12 h, 2 h, 60 dias)", () => {
    expect(parsePortalSettings(base)).toEqual({
      ok: true,
      row: {
        is_open: true,
        cancel_cutoff_hours: 12,
        min_lead_minutes: 120,
        max_days_ahead: 60,
        max_future_bookings: 10,
        no_show_block: null,
        no_show_months: 6,
      },
    });
  });
  it("faltas: vazio = não bloqueia; limites 1–20 e 1–24 meses", () => {
    const r = parsePortalSettings({ ...base, noShowBlock: " 3 " });
    expect(r.ok && r.row.no_show_block).toBe(3);
    expect(parsePortalSettings({ ...base, noShowBlock: "0" }).ok).toBe(false);
    expect(parsePortalSettings({ ...base, noShowBlock: "21" }).ok).toBe(false);
    expect(parsePortalSettings({ ...base, noShowMonths: "0" }).ok).toBe(false);
    expect(parsePortalSettings({ ...base, noShowMonths: "25" }).ok).toBe(false);
  });
  it("recusa valores fora dos limites", () => {
    expect(parsePortalSettings({ ...base, maxDaysAhead: "0" }).ok).toBe(false);
    expect(parsePortalSettings({ ...base, cancelCutoffHours: "-1" }).ok).toBe(
      false,
    );
    expect(parsePortalSettings({ ...base, minLeadHours: "1,5" }).ok).toBe(
      false,
    );
    expect(parsePortalSettings({ ...base, maxFutureBookings: "500" }).ok).toBe(
      false,
    );
  });
});

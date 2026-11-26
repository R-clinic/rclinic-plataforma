import { describe, expect, it } from "vitest";
import { parsePortalSettings } from "./portal";

const base = {
  isOpen: true,
  cancelCutoffHours: "12",
  minLeadHours: "2",
  maxDaysAhead: "60",
  maxFutureBookings: "10",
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
      },
    });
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

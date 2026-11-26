import { describe, expect, it } from "vitest";
import { parseHrSettings } from "./hr";

const base = {
  requireLocation: false,
  lat: "",
  lng: "",
  radius: "150",
  requireNetwork: false,
  ips: "",
  annualLeaveDays: "22",
};

describe("parseHrSettings", () => {
  it("valores por omissão", () => {
    expect(parseHrSettings(base).ok).toBe(true);
  });
  it("exigir localização obriga a ter a localização da clínica", () => {
    expect(parseHrSettings({ ...base, requireLocation: true }).ok).toBe(false);
    const r = parseHrSettings({
      ...base,
      requireLocation: true,
      lat: "40,5546",
      lng: "-8.6827",
    });
    expect(r.ok && [r.row.clinic_lat, r.row.clinic_lng]).toEqual([
      40.5546, -8.6827,
    ]);
  });
  it("rede: lista de endereços, sem repetidos", () => {
    const r = parseHrSettings({
      ...base,
      requireNetwork: true,
      ips: "203.0.113.7, 203.0.113.7\n2001:db8::1",
    });
    expect(r.ok && r.row.allowed_ips).toEqual(["203.0.113.7", "2001:db8::1"]);
    expect(parseHrSettings({ ...base, requireNetwork: true }).ok).toBe(false);
    expect(parseHrSettings({ ...base, ips: "não é ip" }).ok).toBe(false);
  });
});

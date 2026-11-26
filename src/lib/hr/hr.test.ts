import { describe, expect, it } from "vitest";
import {
  clientIp,
  distanceMeters,
  insideClinic,
  onClinicNetwork,
} from "./presence";
import { dayTotals, formatMinutes, nextKinds } from "./time";

const VAGOS = { lat: 40.5546, lng: -8.6827 };

describe("presença na clínica", () => {
  it("distância em metros", () => {
    expect(distanceMeters(VAGOS, VAGOS)).toBe(0);
    // ~111 m por cada 0,001 grau de latitude
    expect(
      Math.round(
        distanceMeters(VAGOS, { lat: VAGOS.lat + 0.001, lng: VAGOS.lng }),
      ),
    ).toBe(111);
  });

  it("dentro / fora / medição imprecisa / sem configuração", () => {
    const clinic = { ...VAGOS, radius: 150 };
    expect(
      insideClinic(
        { lat: VAGOS.lat + 0.001, lng: VAGOS.lng, accuracy: 20 },
        clinic,
      ),
    ).toBe(true);
    expect(
      insideClinic(
        { lat: VAGOS.lat + 0.01, lng: VAGOS.lng, accuracy: 20 },
        clinic,
      ),
    ).toBe(false);
    expect(insideClinic({ ...VAGOS, accuracy: 900 }, clinic)).toBe(false);
    expect(insideClinic(null, clinic)).toBeNull();
    expect(
      insideClinic(VAGOS, { lat: null, lng: null, radius: 150 }),
    ).toBeNull();
  });

  it("rede da clínica pelo endereço de internet", () => {
    const h = (v: Record<string, string>) => ({
      get: (n: string) => v[n] ?? null,
    });
    expect(clientIp(h({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe(
      "203.0.113.7",
    );
    expect(clientIp(h({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
    expect(clientIp(h({ "x-forwarded-for": "<script>" }))).toBeNull();
    expect(onClinicNetwork("203.0.113.7", ["203.0.113.7"])).toBe(true);
    expect(onClinicNetwork("203.0.113.8", ["203.0.113.7"])).toBe(false);
    expect(onClinicNetwork(null, ["203.0.113.7"])).toBe(false);
  });
});

describe("registos de ponto", () => {
  it("o que se pode picar a seguir", () => {
    expect(nextKinds(null)).toEqual(["in"]);
    expect(nextKinds("in")).toEqual(["out", "break_start"]);
    expect(nextKinds("break_start")).toEqual(["break_end"]);
    expect(nextKinds("out")).toEqual(["in"]);
  });

  it("horas por dia, descontando pausas e ignorando anulados", () => {
    const t = (hm: string) => `2026-12-02T${hm}:00Z`; // inverno: Lisboa = UTC
    const r = dayTotals([
      { kind: "in", at: t("09:00") },
      { kind: "break_start", at: t("13:00") },
      { kind: "break_end", at: t("14:00") },
      { kind: "out", at: t("18:30") },
      { kind: "out", at: t("12:00"), voided: true },
    ]);
    expect(r).toEqual([
      { day: "2026-12-02", workedMin: 8 * 60 + 30, breakMin: 60, open: false },
    ]);
  });

  it("dia sem saída fica marcado como incompleto", () => {
    const r = dayTotals([{ kind: "in", at: "2026-12-01T09:00:00Z" }]);
    expect(r[0]).toMatchObject({ open: true, workedMin: 0 });
    const today = dayTotals(
      [{ kind: "in", at: "2026-12-03T09:00:00Z" }],
      new Date("2026-12-03T11:30:00Z"),
    );
    expect(today[0]).toMatchObject({ open: true, workedMin: 150 });
  });

  it("formato de horas", () => {
    expect(formatMinutes(425)).toBe("7 h 05");
    expect(formatMinutes(-30)).toBe("−0 h 30");
  });
});

import { parseLeave, SELF_KINDS } from "./leave";

describe("pedidos de ausência", () => {
  it("válido", () => {
    expect(
      parseLeave(
        {
          kind: "vacation",
          from: "2027-08-02",
          to: "2027-08-13",
          note: " Verão ",
        },
        SELF_KINDS,
      ),
    ).toEqual({
      ok: true,
      kind: "vacation",
      from: "2027-08-02",
      to: "2027-08-13",
      note: "Verão",
    });
  });
  it("o próprio não regista baixas", () => {
    expect(
      parseLeave(
        { kind: "sick", from: "2027-08-02", to: "2027-08-02", note: "" },
        SELF_KINDS,
      ).ok,
    ).toBe(false);
  });
  it("datas ao contrário", () => {
    expect(
      parseLeave(
        { kind: "vacation", from: "2027-08-10", to: "2027-08-02", note: "" },
        SELF_KINDS,
      ),
    ).toEqual({
      ok: false,
      message: "O último dia tem de ser depois do primeiro.",
    });
  });
});

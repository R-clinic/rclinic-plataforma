import { describe, expect, it } from "vitest";
import {
  appointmentHref,
  openAppointmentLabel,
  pickCurrentAppointment,
  type OpenCandidate,
} from "./open-link";

const a = (
  id: string,
  start: string,
  end: string,
  status: OpenCandidate["status"] = "confirmed",
): OpenCandidate => ({ id, startsAt: start, endsAt: end, status });

// 22/12/2026 (inverno: Lisboa = UTC).
const now = new Date("2026-12-22T11:00:00Z");

describe("pickCurrentAppointment", () => {
  it("prefere a de hoje que está a decorrer", () => {
    const r = pickCurrentAppointment(
      [
        a("prox", "2026-12-24T10:00:00Z", "2026-12-24T11:00:00Z"),
        a("agora", "2026-12-22T10:30:00Z", "2026-12-22T11:30:00Z"),
        a("cedo", "2026-12-22T08:00:00Z", "2026-12-22T09:00:00Z"),
      ],
      now,
    );
    expect(r).toEqual({
      appt: expect.objectContaining({ id: "agora" }),
      today: true,
    });
  });

  it("hoje ainda por começar ganha à de outro dia", () => {
    const r = pickCurrentAppointment(
      [
        a("prox", "2026-12-23T10:00:00Z", "2026-12-23T11:00:00Z"),
        a("tarde", "2026-12-22T15:00:00Z", "2026-12-22T16:00:00Z"),
      ],
      now,
    );
    expect(r?.appt.id).toBe("tarde");
    expect(r?.today).toBe(true);
  });

  it("se as de hoje acabaram, abre a última de hoje", () => {
    const r = pickCurrentAppointment(
      [
        a("cedo", "2026-12-22T08:00:00Z", "2026-12-22T09:00:00Z"),
        a("meio", "2026-12-22T09:00:00Z", "2026-12-22T10:00:00Z"),
        a("prox", "2026-12-28T10:00:00Z", "2026-12-28T11:00:00Z"),
      ],
      now,
    );
    expect(r?.appt.id).toBe("meio");
  });

  it("sem nada hoje, a próxima; ignora canceladas e passadas", () => {
    const r = pickCurrentAppointment(
      [
        a("ontem", "2026-12-21T10:00:00Z", "2026-12-21T11:00:00Z"),
        a(
          "hojeX",
          "2026-12-22T15:00:00Z",
          "2026-12-22T16:00:00Z",
          "cancelled_late",
        ),
        a(
          "cx",
          "2026-12-23T09:00:00Z",
          "2026-12-23T10:00:00Z",
          "cancelled_on_time",
        ),
        a("prox", "2026-12-23T10:00:00Z", "2026-12-23T11:00:00Z", "pending"),
      ],
      now,
    );
    expect(r).toEqual({
      appt: expect.objectContaining({ id: "prox" }),
      today: false,
    });
  });

  it("sem marcações → null", () => {
    expect(pickCurrentAppointment([], now)).toBeNull();
    expect(
      pickCurrentAppointment(
        [a("ontem", "2026-12-21T10:00:00Z", "2026-12-21T11:00:00Z")],
        now,
      ),
    ).toBeNull();
  });

  it("usa o dia de Lisboa (verão: 23:30 UTC já é o dia seguinte)", () => {
    const summer = new Date("2026-07-10T22:30:00Z"); // 23:30 em Lisboa, dia 10
    const r = pickCurrentAppointment(
      [a("dia11", "2026-07-10T23:30:00Z", "2026-07-11T00:30:00Z")], // 00:30 do dia 11
      summer,
    );
    expect(r?.today).toBe(false);
  });
});

describe("textos e link", () => {
  it("link para a agenda com a marcação", () => {
    expect(appointmentHref("abc")).toBe("/agenda?marcacao=abc");
  });
  it("rótulo de hoje e de outro dia", () => {
    expect(openAppointmentLabel("2026-12-22T10:30:00Z", true)).toBe(
      "Abrir marcação · hoje 10:30",
    );
    expect(openAppointmentLabel("2026-12-24T10:30:00Z", false)).toBe(
      "Abrir marcação · 24/12, 10:30",
    );
  });
});

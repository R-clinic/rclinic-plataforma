import { describe, expect, it } from "vitest";
import { buildIcs, CALENDAR_TOKEN, feedUrls, icsDate } from "./ical";

const now = new Date("2026-12-21T10:00:00Z");
const id = "0b7c9a3e-1111-4222-8333-444455556666";

describe("agenda pessoal (iCal)", () => {
  it("data em UTC no formato do iCal", () => {
    expect(icsDate(new Date("2026-03-29T01:30:00Z"))).toBe("20260329T013000Z");
  });
  it("só «Ocupado», início e fim, com CRLF", () => {
    const ics = buildIcs(
      [
        {
          id,
          starts_at: "2026-12-22T09:00:00Z",
          ends_at: "2026-12-22T10:00:00Z",
        },
      ],
      now,
      "agenda.rclinicvagos.pt",
    );
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain(`UID:${id}@agenda.rclinicvagos.pt\r\n`);
    expect(ics).toContain("DTSTART:20261222T090000Z\r\n");
    expect(ics).toContain("DTEND:20261222T100000Z\r\n");
    expect(ics).toContain("SUMMARY:Ocupado\r\n");
    expect(ics).not.toMatch(/DESCRIPTION|LOCATION|ATTENDEE|ORGANIZER/);
    expect(ics.split("\r\n").every((l) => l.length <= 75)).toBe(true);
  });
  it("ignora linhas estranhas", () => {
    const ics = buildIcs(
      [
        {
          id: "x",
          starts_at: "2026-12-22T09:00:00Z",
          ends_at: "2026-12-22T10:00:00Z",
        },
        {
          id,
          starts_at: "2026-12-22T10:00:00Z",
          ends_at: "2026-12-22T09:00:00Z",
        },
      ],
      now,
      "h",
    );
    expect(ics).not.toContain("BEGIN:VEVENT");
  });
  it("endereços do link", () => {
    const t = "0123456789abcdef0123456789abcdef";
    expect(CALENDAR_TOKEN.test(t)).toBe(true);
    expect(feedUrls("https://agenda.rclinicvagos.pt/", t)).toEqual({
      https: `https://agenda.rclinicvagos.pt/api/calendario/${t}.ics`,
      webcal: `webcal://agenda.rclinicvagos.pt/api/calendario/${t}.ics`,
    });
  });
});

import { describe, expect, it } from "vitest";
import {
  currentInsurances,
  insuranceHint,
  parseClientInsurance,
  parseActCode,
  parseCredential,
  parseInsurer,
  type ClientInsurance,
} from "./insurance";
import { buildReimbursement } from "./reimbursement";
import { splitByCodes } from "./codes";

describe("parseInsurer", () => {
  it("normaliza o nome e valida o tipo e a ordem", () => {
    expect(
      parseInsurer({
        name: "  Médis  ",
        kind: "insurer",
        isActive: true,
        sort: "",
      }),
    ).toEqual({
      ok: true,
      row: {
        name: "Médis",
        kind: "insurer",
        is_active: true,
        sort: 0,
        site_visible: false,
      },
    });
    expect(
      parseInsurer({
        name: "ADSE",
        kind: "subsystem",
        isActive: true,
        sort: "2",
        siteVisible: true,
      }),
    ).toMatchObject({ ok: true, row: { site_visible: true } });
    expect(
      parseInsurer({ name: "", kind: "insurer", isActive: true, sort: "1" }).ok,
    ).toBe(false);
    expect(
      parseInsurer({ name: "X", kind: "nope", isActive: true, sort: "1" }).ok,
    ).toBe(false);
    expect(
      parseInsurer({ name: "X", kind: "subsystem", isActive: true, sort: "-1" })
        .ok,
    ).toBe(false);
  });
});

describe("parseClientInsurance", () => {
  const ids = ["a"];
  it("entidade da lista, n.º e validade opcionais", () => {
    expect(
      parseClientInsurance(
        { insurerId: "a", memberNumber: " 123 ", validUntil: "" },
        ids,
      ),
    ).toEqual({
      ok: true,
      row: { insurer_id: "a", member_number: "123", valid_until: null },
    });
    expect(
      parseClientInsurance(
        { insurerId: "b", memberNumber: "", validUntil: "" },
        ids,
      ).ok,
    ).toBe(false);
    expect(
      parseClientInsurance(
        { insurerId: "a", memberNumber: "", validUntil: "2026-13-01" },
        ids,
      ).ok,
    ).toBe(false);
  });
});

describe("seguros em vigor", () => {
  const ins = (p: Partial<ClientInsurance>): ClientInsurance => ({
    id: "1",
    insurerId: "a",
    insurerName: "Médis",
    memberNumber: null,
    validUntil: null,
    isActive: true,
    ...p,
  });
  it("só ativos e dentro da validade; o aviso junta os nomes", () => {
    const list = [
      ins({}),
      ins({ insurerName: "ADSE", validUntil: "2026-12-31" }),
      ins({ insurerName: "Multicare", validUntil: "2026-01-01" }),
      ins({ insurerName: "SAMS", isActive: false }),
    ];
    expect(
      currentInsurances(list, "2026-12-17").map((i) => i.insurerName),
    ).toEqual(["Médis", "ADSE"]);
    expect(insuranceHint(list, "2026-12-17")).toBe("Tem seguro: Médis, ADSE");
    expect(insuranceHint([], "2026-12-17")).toBe("");
  });
});

describe("buildReimbursement", () => {
  it("sessões por data, valor e fatura de cada uma; packs à parte", () => {
    const r = buildReimbursement(
      [
        {
          id: "s2",
          startsAt: "2026-12-10T10:00:00Z",
          serviceName: "Fisio",
          code: "2340",
          packId: null,
        },
        {
          id: "s1",
          startsAt: "2026-12-03T10:00:00Z",
          serviceName: "Fisio",
          code: "2340",
          packId: null,
        },
        {
          id: "s3",
          startsAt: "2026-12-12T10:00:00Z",
          serviceName: "Fisio",
          code: null,
          packId: "p1",
        },
        {
          id: "s4",
          startsAt: "2026-12-14T10:00:00Z",
          serviceName: "Fisio",
          code: null,
          packId: null,
        },
      ],
      [
        {
          appointmentId: "s1",
          packId: null,
          amountCents: 3500,
          paidOn: "2026-12-03",
          invoiceNumber: "FR 2026/1",
        },
        {
          appointmentId: "s2",
          packId: null,
          amountCents: 3500,
          paidOn: "2026-12-10",
          invoiceNumber: null,
        },
        {
          appointmentId: null,
          packId: "p1",
          amountCents: 30000,
          paidOn: "2026-12-01",
          invoiceNumber: "FR 2026/2",
        },
      ],
      { p1: "10 sessões" },
    );
    expect(r.rows.map((x) => x.id)).toEqual(["s1", "s2", "s3", "s4"]);
    expect(r.rows[0]).toMatchObject({
      paidCents: 3500,
      invoices: ["FR 2026/1"],
    });
    expect(r.rows[1]).toMatchObject({ paidCents: 3500, invoices: [] });
    expect(r.rows[2]).toMatchObject({ paidCents: 0, packName: "10 sessões" });
    expect(r.packs).toEqual([
      { name: "10 sessões", paidCents: 30000, invoices: ["FR 2026/2"] },
    ]);
    expect(r.totalCents).toBe(37000);
    expect(r.unpaid).toBe(1);
  });
});

describe("splitByCodes", () => {
  const five = ["2273", "2292", "2343", "2345", "2348"].map((code) => ({
    code,
    label: code,
  }));
  it("15 sessões de 30 € com 5 códigos = 6 € cada (como a fatura de exemplo)", () => {
    const r = splitByCodes(45000, 15, five);
    expect(r.ok && r.lines.map((l) => [l.code, l.qty, l.unitCents])).toEqual([
      ["2273", 15, 600],
      ["2292", 15, 600],
      ["2343", 15, 600],
      ["2345", 15, 600],
      ["2348", 15, 600],
    ]);
  });
  it("sem divisão certa ao cêntimo: o primeiro código leva o que sobra", () => {
    const r = splitByCodes(4000, 1, five.slice(0, 3));
    expect(r.ok && r.lines.map((l) => l.unitCents)).toEqual([1334, 1333, 1333]);
  });
  it("o total tem de se dividir certo pelas sessões", () => {
    expect(splitByCodes(10000, 3, five).ok).toBe(false);
    expect(splitByCodes(10000, 0, five).ok).toBe(false);
    expect(splitByCodes(10000, 1, []).ok).toBe(false);
  });
});

describe("credenciais e códigos", () => {
  it("credencial: seguro do cliente, códigos da lista, sessões opcionais", () => {
    expect(
      parseCredential(
        {
          insuranceId: "i",
          number: " A1 ",
          issuedOn: "2026-12-01",
          sessions: "20",
          codes: ["2273", "2273", "2345"],
        },
        ["i"],
        ["2273", "2345"],
      ),
    ).toEqual({
      ok: true,
      row: {
        client_insurance_id: "i",
        number: "A1",
        issued_on: "2026-12-01",
        sessions: 20,
        codes: ["2273", "2345"],
      },
    });
    expect(
      parseCredential(
        {
          insuranceId: "x",
          number: "",
          issuedOn: "",
          sessions: "",
          codes: ["2273"],
        },
        ["i"],
        ["2273"],
      ).ok,
    ).toBe(false);
    expect(
      parseCredential(
        { insuranceId: "i", number: "", issuedOn: "", sessions: "", codes: [] },
        ["i"],
        ["2273"],
      ).ok,
    ).toBe(false);
    expect(
      parseCredential(
        {
          insuranceId: "i",
          number: "",
          issuedOn: "",
          sessions: "0",
          codes: ["2273"],
        },
        ["i"],
        ["2273"],
      ).ok,
    ).toBe(false);
    expect(
      parseCredential(
        {
          insuranceId: "i",
          number: "",
          issuedOn: "",
          sessions: "",
          codes: ["9999"],
        },
        ["i"],
        ["2273"],
      ).ok,
    ).toBe(false);
  });
  it("código do ato", () => {
    expect(
      parseActCode({ code: " 2273 ", label: " Ultra-sons ", isActive: true }),
    ).toEqual({
      ok: true,
      row: { code: "2273", label: "Ultra-sons", is_active: true },
    });
    expect(parseActCode({ code: "22 73", label: "x", isActive: true }).ok).toBe(
      false,
    );
    expect(parseActCode({ code: "2273", label: "", isActive: true }).ok).toBe(
      false,
    );
  });
});

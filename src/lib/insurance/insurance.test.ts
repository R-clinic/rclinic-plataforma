import { describe, expect, it } from "vitest";
import {
  currentInsurances,
  insuranceHint,
  parseClientInsurance,
  parseInsurer,
  type ClientInsurance,
} from "./insurance";
import { buildReimbursement } from "./reimbursement";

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
      row: { name: "Médis", kind: "insurer", is_active: true, sort: 0 },
    });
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

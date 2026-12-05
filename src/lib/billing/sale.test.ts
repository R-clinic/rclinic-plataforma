import { describe, expect, it } from "vitest";
import {
  appointmentLine,
  buildCheckout,
  finalConsumerAllowed,
  otherLine,
  packLine,
  saleTotal,
  serviceLine,
} from "./sale";

const appt = appointmentLine(
  {
    id: "a1",
    starts_at: "2026-12-05T10:00:00Z",
    status: "confirmed",
    service: "Consulta de Fisioterapia",
    due_cents: 3000,
  },
  "hoje, 10:00",
);
const svc = serviceLine({
  id: "s1",
  name: "Pressoterapia",
  discipline: "Fisioterapia",
  price_cents: 2000,
});
const pack = packLine({
  id: "p1",
  name: "Pack 5",
  sessions: 5,
  price_cents: 14000,
});

describe("venda rápida", () => {
  it("começa com o valor em falta e soma o total", () => {
    expect(appt.amount).toBe("30,00");
    expect(pack.label).toBe("Pack 5 (5 sessões)");
    expect(saleTotal([appt, svc, pack])).toBe(19000);
    expect(saleTotal([appt, otherLine()])).toBe(3000);
  });

  it("prepara as linhas para a base de dados", () => {
    const other = { ...otherLine(), label: " Bola de pilates ", amount: "12" };
    const r = buildCheckout([appt, svc, pack, other], "mbway");
    expect(r).toEqual({
      ok: true,
      lines: [
        { kind: "appointment", appointment_id: "a1", amount_cents: 3000 },
        { kind: "service", service_id: "s1", amount_cents: 2000 },
        { kind: "pack", pack_type_id: "p1", amount_cents: 14000 },
        { kind: "other", note: "Bola de pilates", amount_cents: 1200 },
      ],
    });
  });

  it("explica o que está mal", () => {
    expect(buildCheckout([], "cash")).toEqual({
      ok: false,
      message: "Junta pelo menos uma linha à venda.",
    });
    expect(buildCheckout([{ ...appt, amount: "35" }], "cash")).toEqual({
      ok: false,
      message:
        "«Consulta de Fisioterapia · hoje, 10:00»: falta pagar só 30,00 €.",
    });
    expect(buildCheckout([{ ...svc, amount: "abc" }], "cash").ok).toBe(false);
    expect(buildCheckout([{ ...otherLine(), amount: "5" }], "cash")).toEqual({
      ok: false,
      message: "Escreve a que se refere a linha «Outro».",
    });
  });

  it("em dívida só marcações e packs, sem olhar ao valor", () => {
    expect(buildCheckout([svc], "debt")).toEqual({
      ok: false,
      message: "Só marcações e packs podem ficar em dívida.",
    });
    const r = buildCheckout([{ ...appt, amount: "" }, pack], "debt");
    expect(r.ok).toBe(true);
  });

  it("consumidor final só abaixo do limite", () => {
    expect(finalConsumerAllowed(99999, 100000)).toBe(true);
    expect(finalConsumerAllowed(100000, 100000)).toBe(false);
  });
});

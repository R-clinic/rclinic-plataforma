import { describe, expect, it } from "vitest";
import {
  appointmentLine,
  buildCheckout,
  finalConsumerAllowed,
  otherLine,
  packLine,
  productLine,
  stockWarning,
  withQty,
  saleTotal,
  serviceLine,
  draftLines,
  restoreDraft,
  type SaleContext,
  type SaleLine,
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

describe("produtos na venda", () => {
  const prod = productLine({
    id: "pr1",
    name: "Creme",
    price_cents: 1250,
    stock: 2,
  });
  it("quantidade muda o valor e vai para a base de dados", () => {
    const three = withQty(prod, "3");
    expect(three.amount).toBe("37,50");
    expect(buildCheckout([three], "cash")).toEqual({
      ok: true,
      lines: [
        { kind: "product", product_id: "pr1", quantity: 3, amount_cents: 3750 },
      ],
    });
  });
  it("avisa sem bloquear quando não chega o stock", () => {
    expect(stockWarning(withQty(prod, "2"))).toBeNull();
    expect(stockWarning(withQty(prod, "3"))).toMatch(/Só há 2 em stock/);
    expect(
      stockWarning(
        productLine({ id: "pr2", name: "Bola", price_cents: 900, stock: 0 }),
      ),
    ).toMatch(/Sem stock/);
  });
  it("recusa quantidade inválida, valor acima e dívida", () => {
    expect(buildCheckout([withQty(prod, "0")], "cash").ok).toBe(false);
    expect(buildCheckout([{ ...prod, amount: "13,00" }], "cash").ok).toBe(
      false,
    );
    expect(buildCheckout([prod], "debt").ok).toBe(false);
  });
});

describe("venda a meio", () => {
  const ctx = {
    client: {
      id: "c",
      name: "Ana",
      nif: null,
      invoice_nif: null,
      has_email: false,
    },
    due: [
      {
        id: "a1",
        starts_at: "2026-12-22T10:00:00Z",
        status: "confirmed",
        service: "Fisio",
        due_cents: 4000,
      },
    ],
    services: [
      { id: "s1", name: "Massagem", discipline: "Fisio", price_cents: 3000 },
    ],
    packs: [],
    products: [{ id: "p1", name: "Bola", price_cents: 1000, stock: 3 }],
    debt_cents: 0,
    invoicing: null,
  } satisfies SaleContext;

  it("guarda e volta a montar a venda, sem o que deixou de existir", () => {
    const lines: SaleLine[] = [
      appointmentLine(ctx.due[0], "22/12 10:00"),
      withQty(productLine(ctx.products[0]), "2"),
      { ...otherLine(), label: "Banda", amount: "5,00" },
      {
        key: "x",
        kind: "pack",
        id: "gone",
        label: "Pack",
        max: 100,
        amount: "1,00",
      },
    ];
    const saved = draftLines(lines);
    expect(saved[1]).toEqual({
      kind: "product",
      id: "p1",
      amount: "20,00",
      qty: "2",
    });
    const back = restoreDraft(
      JSON.parse(JSON.stringify(saved)),
      ctx,
      () => "agora",
    );
    expect(back.dropped).toBe(1);
    expect(back.lines.map((l) => l.kind)).toEqual([
      "appointment",
      "product",
      "other",
    ]);
    expect(saleTotal(back.lines)).toBe(4000 + 2000 + 500);
    expect(restoreDraft("lixo", ctx, () => "").lines).toEqual([]);
  });
});

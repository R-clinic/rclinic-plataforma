import { describe, expect, it } from "vitest";
import { paymentRequestEmail } from "./email";
import {
  paymentProviderFromEnv,
  testProvider,
  testReference,
} from "./providers";
import {
  formatReference,
  initialPicked,
  payHref,
  mbwayPhone,
  ONLINE_OPTIONS,
  PAYABLE_KEY,
  onlineError,
  parseOnlinePayment,
  parseOnlineSettings,
  parsePayables,
  totalOf,
} from "./rules";

describe("as 7 opções de pagamento online", () => {
  it("são 7, e as das partes A e B têm interruptor", () => {
    expect(ONLINE_OPTIONS).toHaveLength(7);
    expect(ONLINE_OPTIONS.filter((o) => o.column).map((o) => o.id)).toEqual([
      "pilates",
      "packs",
      "debts",
      "requests",
      "before",
      "single",
    ]);
    expect(ONLINE_OPTIONS.filter((o) => !o.column).every((o) => o.soon)).toBe(
      true,
    );
  });
});

describe("parsePayables", () => {
  it("lê as linhas da BD e ignora as estranhas", () => {
    const lines = parsePayables([
      {
        key: "p:1",
        kind: "pack",
        label: "Pack",
        amount_cents: 35000,
        due_on: "2026-12-01",
        overdue: true,
      },
      { key: "a:2", kind: "upcoming", amount_cents: 4000 },
      { key: "e:3", kind: "class", amount_cents: 1500 },
      { key: "x", kind: "outro" },
      null,
    ]);
    expect(lines).toEqual([
      {
        key: "p:1",
        kind: "pack",
        label: "Pack",
        amountCents: 35000,
        dueOn: "2026-12-01",
        overdue: true,
      },
      {
        key: "a:2",
        kind: "upcoming",
        label: "",
        amountCents: 4000,
        dueOn: null,
        overdue: false,
      },
      {
        key: "e:3",
        kind: "class",
        label: "",
        amountCents: 1500,
        dueOn: null,
        overdue: false,
      },
    ]);
    expect(parsePayables("lixo")).toEqual([]);
  });

  it("soma só as escolhidas", () => {
    const lines = parsePayables([
      { key: "a", kind: "pack", amount_cents: 100 },
      { key: "b", kind: "appointment", amount_cents: 250 },
    ]);
    expect(totalOf(lines, ["b"])).toBe(250);
    expect(totalOf(lines, ["a", "b", "zz"])).toBe(350);
  });
});

describe("parseOnlinePayment", () => {
  it("lê o pagamento e o estado", () => {
    const p = parseOnlinePayment({
      id: "x",
      method: "mb_reference",
      amount_cents: 6000,
      status: "expired",
      mb_entity: "12345",
      mb_reference: "123456789",
      lines: [{ label: "Pilates", amount_cents: 6000 }],
    });
    expect(p?.status).toBe("expired");
    expect(p?.lines[0]).toEqual({ label: "Pilates", amountCents: 6000 });
    expect(parseOnlinePayment(null)).toBeNull();
  });
});

describe("mbwayPhone", () => {
  it("aceita telemóveis portugueses", () => {
    expect(mbwayPhone("912 345 678")).toBe("912345678");
    expect(mbwayPhone("+351 936 000 111")).toBe("936000111");
  });
  it("recusa fixos e números estrangeiros", () => {
    expect(mbwayPhone("234 000 000")).toBeNull();
    expect(mbwayPhone("+44 7700 900123")).toBeNull();
    expect(mbwayPhone("")).toBeNull();
  });
});

it("a referência Multibanco mostra-se em grupos de 3", () => {
  expect(formatReference("123456789")).toBe("123 456 789");
  expect(formatReference(null)).toBe("");
});

it("os erros da BD passam a português", () => {
  expect(onlineError({ code: "23514", hint: "online_changed" })).toMatch(
    /já não está por pagar/,
  );
  expect(onlineError({ code: "42501" })).toBe("Sem permissão.");
  expect(onlineError(null, "X")).toBe("X");
});

describe("Definições → Pagamentos online", () => {
  const base = {
    allow_pilates: true,
    allow_packs: false,
    allow_debts: false,
    allow_requests: true,
    allow_upcoming: false,
    allow_classes: true,
    method_mbway: true,
    method_reference: false,
    reference_days: "3",
    request_days: "7",
  };
  it("aceita e converte os dias", () => {
    const r = parseOnlineSettings(base);
    expect(r.ok && r.value.reference_days).toBe(3);
  });
  it("precisa de pelo menos uma forma de pagamento", () => {
    expect(parseOnlineSettings({ ...base, method_mbway: false }).ok).toBe(
      false,
    );
  });
  it("prazos dentro dos limites", () => {
    expect(parseOnlineSettings({ ...base, reference_days: "0" }).ok).toBe(
      false,
    );
    expect(parseOnlineSettings({ ...base, request_days: "61" }).ok).toBe(false);
  });
});

describe("empresa de pagamentos", () => {
  it("sem empresa ligada fica em modo de teste", () => {
    expect(paymentProviderFromEnv({}).live).toBe(false);
    expect(
      paymentProviderFromEnv({ PAYMENTS_PROVIDER: "ifthenpay" }).live,
    ).toBe(false);
  });
  it("o modo de teste dá uma referência de 9 algarismos, sempre a mesma", async () => {
    const id = "0f9a1b2c-3d4e-5f60-7a8b-9c0d1e2f3a4b";
    const r = await testProvider.start({
      paymentId: id,
      amountCents: 100,
      method: "mb_reference",
      phone: null,
      expiresAt: "",
    });
    expect(r.ok && r.reference).toBe(testReference(id));
    expect(testReference(id)).toMatch(/^\d{9}$/);
    expect(
      await testProvider.parseCallback(new Request("http://x")),
    ).toBeNull();
  });
});

describe("email do pedido de pagamento", () => {
  const e = paymentRequestEmail({
    firstName: "Ana",
    amountCents: 6000,
    expiresAt: "2026-12-26T12:00:00Z",
    url: "https://agenda.rclinicvagos.pt/pagar/abc",
  });
  it("diz o valor e leva o link", () => {
    expect(e.subject).toContain("60,00");
    expect(e.text).toContain("Olá Ana,");
    expect(e.text).toContain("https://agenda.rclinicvagos.pt/pagar/abc");
    expect(e.html).toContain('href="https://agenda.rclinicvagos.pt/pagar/abc"');
  });
  it("não fala de serviços nem de saúde", () => {
    expect(e.text).not.toMatch(/fisio|consulta|pilates|sessão|tratamento/i);
  });
  it("escapa o nome no HTML", () => {
    const x = paymentRequestEmail({
      firstName: "<b>",
      amountCents: 1,
      expiresAt: "2026-12-26T12:00:00Z",
      url: "https://x/pagar/1",
    });
    expect(x.html).not.toContain("<b>,");
  });
});

describe("pagar já (link da consulta ou da aula)", () => {
  const lines = parsePayables([
    {
      key: "m:p:2026-11-01",
      kind: "pilates",
      amount_cents: 6000,
      overdue: true,
    },
    { key: "a:x1", kind: "upcoming", amount_cents: 4000, overdue: false },
    { key: "e:y2", kind: "class", amount_cents: 1500, overdue: false },
  ]);
  it("o link escolhe só o que se pediu", () => {
    expect(initialPicked(lines, "a:x1")).toEqual(["a:x1"]);
    expect(initialPicked(lines, "a:x1,e:y2")).toEqual(["a:x1", "e:y2"]);
  });
  it("sem link (ou link antigo), escolhe o que está em atraso", () => {
    expect(initialPicked(lines, undefined)).toEqual(["m:p:2026-11-01"]);
    expect(initialPicked(lines, "a:ja-pago")).toEqual(["m:p:2026-11-01"]);
    expect(initialPicked(lines, "<script>")).toEqual(["m:p:2026-11-01"]);
  });
  it("monta o link", () => {
    expect(payHref(["a:x1", "e:y2"])).toBe(
      "/cliente/pagamentos?pagar=a%3Ax1%2Ce%3Ay2",
    );
  });
});

it("aceita as chaves das linhas por pagar (e recusa o resto)", () => {
  const id = "0b9f3c1e-1111-4a2b-9c3d-123456789abc";
  expect(PAYABLE_KEY.test(`m:${id}:2026-12-01`)).toBe(true);
  for (const p of ["p", "a", "e"])
    expect(PAYABLE_KEY.test(`${p}:${id}`)).toBe(true);
  expect(PAYABLE_KEY.test(`x:${id}`)).toBe(false);
  expect(PAYABLE_KEY.test("a:1; drop")).toBe(false);
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { job, settings } from "./invoice-fixtures";
import { invoicePdfUrl, issueInvoice } from "./invoice-issue";
import {
  createMoloni,
  MoloniError,
  moloniCredsFromEnv,
  type MoloniClient,
  resetMoloniTokens,
} from "./moloni";

/** Moloni falso: responde por endereço e guarda os pedidos. */
function fake(answers: Record<string, unknown | ((b: unknown) => unknown)>) {
  const calls: { path: string; body: Record<string, unknown> }[] = [];
  const client: MoloniClient = {
    async call<T>(path: string, body: Record<string, unknown> = {}) {
      calls.push({ path, body });
      const a = answers[path];
      if (a instanceof Error) throw a;
      return (typeof a === "function" ? a(body) : a) as T;
    },
  };
  return { client, calls };
}

const base = {
  "customers/getByVat": [{ customer_id: 77 }],
  "products/getByReference": (b: unknown) => [
    {
      product_id:
        { CONSULTA: 11, PILATES: 12, OUTRO: 13 }[
          (b as { reference: string }).reference
        ] ?? 0,
    },
  ],
  "invoiceReceipts/insert": { valid: 1, document_id: 500 },
  "invoiceReceipts/getOne": {
    document_id: 500,
    number: 15,
    document_set: { name: "2026" },
    document_type: { saft_code: "FR" },
  },
};

describe("emitir no Moloni", () => {
  it("emite e devolve o número", async () => {
    const { client, calls } = fake(base);
    const r = await issueInvoice(client, job, settings, "2026-12-04");
    expect(r).toEqual({
      status: "issued",
      number: "FR 2026/15",
      documentId: 500,
      issuedOn: "2026-12-04",
    });
    expect(calls.map((c) => c.path)).toEqual([
      "customers/getByVat",
      "products/getByReference",
      "products/getByReference",
      "products/getByReference",
      "invoiceReceipts/insert",
      "invoiceReceipts/getOne",
    ]);
    expect(calls[0].body).toEqual({ company_id: 5, vat: "123456789" });
  });

  it("consumidor final usa o NIF 999999990 e tem de existir no Moloni", async () => {
    const { client, calls } = fake({ ...base, "customers/getByVat": [] });
    const r = await issueInvoice(
      client,
      { ...job, nif: null },
      settings,
      "2026-12-04",
    );
    expect(calls[0].body.vat).toBe("999999990");
    expect(r).toMatchObject({ status: "failed", retry: false });
  });

  it("cliente com NIF que não existe é criado", async () => {
    const { client, calls } = fake({
      ...base,
      "customers/getByVat": [],
      "customers/insert": { valid: 1, customer_id: 88 },
    });
    const r = await issueInvoice(client, job, settings, "2026-12-04");
    expect(r.status).toBe("issued");
    const ins = calls.find((c) => c.path === "customers/insert")!.body;
    expect(ins).toMatchObject({
      vat: "123456789",
      number: "123456789",
      name: "Ana F. Lda",
      zip_code: "3840-000",
      country_id: 1,
      maturity_date_id: 3,
    });
    expect(
      calls.find((c) => c.path === "invoiceReceipts/insert")!.body.customer_id,
    ).toBe(88);
  });

  it("ao repetir, procura primeiro pela referência (não emite duas vezes)", async () => {
    const { client, calls } = fake(base);
    const r = await issueInvoice(
      client,
      { ...job, attempts: 2 },
      settings,
      "2026-12-04",
    );
    expect(r).toMatchObject({ status: "issued", number: "FR 2026/15" });
    expect(calls.map((c) => c.path)).toEqual(["invoiceReceipts/getOne"]);
    expect(calls[0].body.our_reference).toBe("RC-0b6c2a4e1111");
  });

  it("recusa do Moloni não se repete; rede em baixo repete", async () => {
    const refused = fake({
      ...base,
      "invoiceReceipts/insert": [{ code: "2 products", description: "x" }],
    });
    expect(
      await issueInvoice(refused.client, job, settings, "2026-12-04"),
    ).toMatchObject({ status: "failed", retry: false });
    const down = fake({
      ...base,
      "customers/getByVat": new MoloniError("Sem ligação", true),
    });
    expect(
      await issueInvoice(down.client, job, settings, "2026-12-04"),
    ).toEqual({ status: "failed", error: "Sem ligação", retry: true });
  });

  it("link do PDF só https", async () => {
    expect(
      await invoicePdfUrl(
        fake({ "documents/getPDFLink": { url: "https://x/y.pdf" } }).client,
        5,
        500,
      ),
    ).toBe("https://x/y.pdf");
    expect(
      await invoicePdfUrl(
        fake({ "documents/getPDFLink": { url: "javascript:1" } }).client,
        5,
        500,
      ),
    ).toBeNull();
  });
});

describe("cliente da API", () => {
  beforeEach(() => resetMoloniTokens());
  const creds = {
    clientId: "id",
    clientSecret: "sec",
    username: "u@x.pt",
    password: "pw",
  };

  it("sem as 4 variáveis = modo de teste", () => {
    expect(moloniCredsFromEnv({})).toBeNull();
    expect(
      moloniCredsFromEnv({
        MOLONI_CLIENT_ID: "a",
        MOLONI_CLIENT_SECRET: "b",
        MOLONI_USERNAME: "c",
        MOLONI_PASSWORD: "d",
      }),
    ).not.toBeNull();
  });

  it("entra uma vez e reaproveita o token", async () => {
    const f = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes("/grant/"))
        return Response.json({
          access_token: "T1",
          refresh_token: "R1",
          expires_in: 3600,
        });
      return Response.json([{ company_id: 5, name: "Rclinic" }]);
    });
    const m = createMoloni(creds, f as unknown as typeof fetch);
    await m.call("companies/getAll");
    await m.call("companies/getAll");
    const urls = f.mock.calls.map((c) => String(c[0]));
    expect(urls.filter((u) => u.includes("/grant/"))).toHaveLength(1);
    expect(urls[0]).toContain("grant_type=password");
    expect(urls[1]).toBe(
      "https://api.moloni.pt/v1/companies/getAll/?access_token=T1&json=true&human_errors=true",
    );
  });

  it("token recusado: entra de novo e tenta outra vez", async () => {
    let n = 0;
    const f = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes("/grant/"))
        return Response.json({ access_token: `T${++n}`, expires_in: 3600 });
      if (u.includes("access_token=T1"))
        return Response.json({ error: "invalid_grant" }, { status: 400 });
      return Response.json({ ok: 1 });
    });
    const m = createMoloni(creds, f as unknown as typeof fetch);
    expect(await m.call("companies/getAll")).toEqual({ ok: 1 });
  });

  it("servidor em baixo = falha passageira", async () => {
    const f = vi.fn(async (url: string | URL | Request) =>
      String(url).includes("/grant/")
        ? Response.json({ access_token: "T", expires_in: 3600 })
        : new Response("x", { status: 503 }),
    );
    const m = createMoloni(creds, f as unknown as typeof fetch);
    await expect(m.call("companies/getAll")).rejects.toMatchObject({
      retry: true,
    });
  });
});

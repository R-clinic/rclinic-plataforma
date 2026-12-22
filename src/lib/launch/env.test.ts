import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

describe("envFlagsFrom", async () => {
  const { envFlagsFrom } = await import("./env");
  it("nada definido = tudo em teste", () => {
    expect(envFlagsFrom({})).toEqual({
      email: false,
      sms: false,
      push: false,
      moloni: false,
      payments: false,
      oauth: false,
      secretKey: false,
      domain: false,
    });
  });
  it("lê as mesmas regras dos envios verdadeiros", () => {
    const f = envFlagsFrom({
      BREVO_API_KEY: "k",
      EMAIL_PROVIDER: "brevo",
      EMAIL_FROM: "geral@rclinicvagos.pt",
      MOLONI_CLIENT_ID: "a",
      MOLONI_CLIENT_SECRET: "b",
      MOLONI_USERNAME: "c",
      MOLONI_PASSWORD: "d",
      SUPABASE_SECRET_KEY: "s",
      NEXT_PUBLIC_SITE_URL: "https://agenda.rclinicvagos.pt",
    });
    expect(f).toMatchObject({
      email: true,
      sms: false,
      moloni: true,
      secretKey: true,
      domain: true,
    });
  });
});

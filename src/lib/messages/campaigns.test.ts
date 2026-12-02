import { describe, expect, it } from "vitest";
import { audienceText, parseCampaign, smsPreview } from "./campaigns";

const url = "https://agenda.rclinicvagos.pt";
const base = {
  name: "Natal",
  channel: "email",
  subject: "Novidades",
  body: "Olá {nome}!",
  audience: "all",
  months: "6",
};

describe("parseCampaign", () => {
  it("email precisa de assunto", () => {
    expect(parseCampaign({ ...base, subject: "" }, url).ok).toBe(false);
    const r = parseCampaign(base, url);
    expect(r.ok && r.row).toMatchObject({
      channel: "email",
      subject: "Novidades",
    });
  });
  it("SMS: sem assunto e no máximo 3 SMS", () => {
    const r = parseCampaign({ ...base, channel: "sms" }, url);
    expect(r.ok && r.row.subject).toBe(null);
    expect(
      parseCampaign({ ...base, channel: "sms", body: "a".repeat(420) }, url).ok,
    ).toBe(false);
  });
  it("meses só nos filtros por visita", () => {
    expect(
      parseCampaign({ ...base, audience: "lapsed", months: "0" }, url).ok,
    ).toBe(false);
    expect(
      parseCampaign({ ...base, audience: "all", months: "" }, url).ok,
    ).toBe(true);
    expect(parseCampaign({ ...base, audience: "outro" }, url).ok).toBe(false);
  });
});

describe("smsPreview", () => {
  it("conta o link de saída", () => {
    const p = smsPreview("Promoção de Natal!", url);
    expect(p.text).toContain("Sair: agenda.rclinicvagos.pt/sair/");
    expect(p.parts).toBe(1);
  });
});

describe("audienceText", () => {
  it("frases simples", () => {
    expect(audienceText("lapsed", 6)).toBe("Não vêm há 6 meses");
    expect(audienceText("recent", 1)).toBe("Vieram no último mês");
  });
});

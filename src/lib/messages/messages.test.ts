import { describe, expect, it } from "vitest";
import { providersFromEnv } from "./providers";
import { type ClinicInfo, renderEmail, renderSms } from "./templates";
import { displayPhone, smsParts, toSmsText } from "./text";

const clinic: ClinicInfo = {
  phone: "+351234000000",
  address: "Rua Exemplo 1, 3840-000 Vagos",
  portalOpen: true,
  appUrl: "https://agenda.rclinicvagos.pt",
};
// 2 dez 2026, 10:00 em Lisboa; consulta a 3 dez (quinta) às 09:30.
const now = new Date("2026-12-02T10:00:00Z");
const tomorrow = "2026-12-03T09:30:00Z";

describe("toSmsText", () => {
  it("tira acentos e caracteres que contam a dobrar", () => {
    expect(toSmsText("João Ção — amanhã às 10h…")).toBe(
      "Joao Cao - amanha as 10h...",
    );
    expect(toSmsText("Inês “Maria”")).toBe('Ines "Maria"');
  });
  it("conta as partes do SMS", () => {
    expect(smsParts("a".repeat(160))).toBe(1);
    expect(smsParts("a".repeat(161))).toBe(2);
  });
  it("mostra o telefone português com espaços", () => {
    expect(displayPhone("+351234000000")).toBe("234 000 000");
    expect(displayPhone("+447700900000")).toBe("+447700900000");
  });
});

describe("renderSms", () => {
  it("lembrete da véspera: um só SMS, sem acentos e sem dados de saúde", () => {
    const t = renderSms(
      {
        kind: "reminder",
        channel: "sms",
        firstName: "Conceição",
        startsAt: tomorrow,
        offerExpiresAt: null,
        now,
      },
      clinic,
    );
    expect(t).toBe(
      "Rclinic: Ola Conceicao, lembramos a sua consulta amanha (qui 03/12) as 09:30. Se nao puder vir, avise-nos: 234 000 000",
    );
    expect(t.length).toBeLessThanOrEqual(160);
    expect(t).toMatch(/^[\x20-\x7E]+$/);
  });
  it("nome muito comprido não passa dos 160", () => {
    const t = renderSms(
      {
        kind: "reminder",
        channel: "sms",
        firstName: "Maximiliano-Alexandrino",
        startsAt: tomorrow,
        offerExpiresAt: null,
        now,
      },
      { ...clinic, phone: "+447700900000123" },
    );
    expect(t.length).toBeLessThanOrEqual(160);
  });
  it("aula e vaga do Pilates", () => {
    expect(
      renderSms(
        {
          kind: "class_reminder",
          channel: "sms",
          firstName: "Ana",
          startsAt: tomorrow,
          offerExpiresAt: null,
          now,
        },
        clinic,
      ),
    ).toContain("a sua aula amanha");
    const offer = renderSms(
      {
        kind: "waitlist_offer",
        channel: "sms",
        firstName: "Ana",
        startsAt: "2026-12-02T18:00:00Z",
        offerExpiresAt: "2026-12-02T12:00:00Z",
        now,
      },
      clinic,
    );
    expect(offer).toBe(
      "Rclinic: Ola Ana, abriu uma vaga na aula de hoje as 18:00. Confirme ate as 12:00 em agenda.rclinicvagos.pt/cliente/pilates.",
    );
  });
  it("sem telefone da clínica: aponta para a área de cliente", () => {
    expect(
      renderSms(
        {
          kind: "reminder",
          channel: "sms",
          firstName: "Ana",
          startsAt: tomorrow,
          offerExpiresAt: null,
          now,
        },
        { ...clinic, phone: null },
      ),
    ).toContain("Para desmarcar: agenda.rclinicvagos.pt/cliente");
  });
});

describe("renderEmail", () => {
  it("lembrete com assunto, morada e como avisar", () => {
    const e = renderEmail(
      {
        kind: "reminder",
        channel: "email",
        firstName: "Ana",
        startsAt: tomorrow,
        offerExpiresAt: null,
        now,
      },
      clinic,
    );
    expect(e.subject).toBe("Lembrete: consulta amanhã às 09:30");
    expect(e.text).toContain(
      "Lembramos a sua consulta amanhã (quinta-feira, 03/12), às 09:30.",
    );
    expect(e.text).toContain("Morada: Rua Exemplo 1");
    expect(e.text).toContain("telefone 234 000 000");
    expect(e.html).toContain("Lembrete da sua consulta");
  });
  it("escapa o nome no HTML", () => {
    const e = renderEmail(
      {
        kind: "reminder",
        channel: "email",
        firstName: "<b>Ana</b>",
        startsAt: tomorrow,
        offerExpiresAt: null,
        now,
      },
      clinic,
    );
    expect(e.html).not.toContain("<b>Ana</b>");
    expect(e.html).toContain("&lt;b&gt;Ana&lt;/b&gt;");
  });
});

describe("providersFromEnv", () => {
  it("sem configuração: modo de teste (nada sai)", () => {
    const p = providersFromEnv({});
    expect(p.sms.live).toBe(false);
    expect(p.email.live).toBe(false);
  });
  it("Brevo só com chave (e remetente para o email)", () => {
    expect(providersFromEnv({ SMS_PROVIDER: "brevo" }).sms.live).toBe(false);
    expect(
      providersFromEnv({ SMS_PROVIDER: "brevo", BREVO_API_KEY: "x" }).sms.live,
    ).toBe(true);
    expect(
      providersFromEnv({ EMAIL_PROVIDER: "brevo", BREVO_API_KEY: "x" }).email
        .live,
    ).toBe(false);
    expect(
      providersFromEnv({
        EMAIL_PROVIDER: "brevo",
        BREVO_API_KEY: "x",
        EMAIL_FROM: "geral@exemplo.pt",
      }).email.live,
    ).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import { providersFromEnv } from "./providers";
import {
  campaignSmsText,
  type ClinicInfo,
  fillName,
  overdueMonthsText,
  parseOverdueDetails,
  parseDetails,
  renderEmail,
  renderPush,
  renderSms,
} from "./templates";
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
  it("lembrete com o link «Confirme ou desmarque» cabe num SMS", () => {
    const t = renderSms(
      {
        kind: "reminder",
        channel: "sms",
        firstName: "Maximiliano",
        startsAt: tomorrow,
        offerExpiresAt: null,
        now,
        replyUrl: "https://agenda.rclinicvagos.pt/r/0123456789abcdef",
      },
      clinic,
    );
    expect(t).toBe(
      "Rclinic: Ola Maximiliano, lembramos a sua consulta amanha (qui 03/12) as 09:30. Confirme ou desmarque: agenda.rclinicvagos.pt/r/0123456789abcdef",
    );
    expect(t.length).toBeLessThanOrEqual(160);
  });
  it("email do lembrete com botão «Confirmar ou desmarcar»", () => {
    const url = "https://agenda.rclinicvagos.pt/r/0123456789abcdef";
    const e = renderEmail(
      {
        kind: "reminder",
        channel: "email",
        firstName: "Ana",
        startsAt: tomorrow,
        offerExpiresAt: null,
        now,
        replyUrl: url,
      },
      clinic,
    );
    expect(e.text).toContain(`Confirme que vem ou desmarque aqui: ${url}`);
    expect(e.html).toContain(`href="${url}"`);
    expect(e.html).toContain("Confirmar ou desmarcar");
  });
  it("email do inquérito: link, deixar de receber e nada sobre a consulta", () => {
    const url = "https://agenda.rclinicvagos.pt/inquerito/0123456789abcdef";
    const unsub = "https://agenda.rclinicvagos.pt/sair/fedcba9876543210";
    const e = renderEmail(
      {
        kind: "survey",
        channel: "email",
        firstName: "Ana",
        startsAt: null,
        offerExpiresAt: null,
        now,
        surveyUrl: url,
        unsubUrl: unsub,
      },
      clinic,
    );
    expect(e.subject).toBe("Como correu na Rclinic?");
    expect(e.text).toContain(`Responder: ${url}`);
    expect(e.text).toContain(`Para deixar de receber: ${unsub}`);
    expect(e.html).toContain(`href="${url}"`);
    expect(e.text).not.toMatch(/fisio|consulta de|Dr/i);
  });
  it("convite para voltar: só factos, link para marcar e deixar de receber", () => {
    const unsub = "https://agenda.rclinicvagos.pt/sair/abcdef0123456789";
    const input = {
      kind: "winback" as const,
      channel: "email" as const,
      firstName: "Ana",
      startsAt: null,
      offerExpiresAt: null,
      now,
      unsubUrl: unsub,
    };
    const e = renderEmail(input, clinic);
    expect(e.subject).toBe("Há algum tempo que não nos vemos");
    expect(e.text).toContain("Olá Ana,");
    expect(e.text).toContain(
      "Marcar: https://agenda.rclinicvagos.pt/cliente/marcar",
    );
    expect(e.text).toContain("234 000 000");
    expect(e.text).toContain(`Para deixar de receber: ${unsub}`);
    expect(e.html).toContain(`href="${unsub}"`);
    // Nada de saúde, serviço, profissional, promessas nem preços.
    expect(e.text).not.toMatch(
      /fisio|psico|pilates|tratamento|melhor|dor|alta|€|desconto|promo/i,
    );
    const closed = renderEmail(input, { ...clinic, portalOpen: false });
    expect(closed.text).not.toContain("/cliente");
    expect(closed.text).toContain("ligue-nos para o 234 000 000");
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

const base = {
  firstName: "Ana",
  startsAt: null,
  offerExpiresAt: null,
  now,
};

describe("avisos de marcação (email)", () => {
  it("uma marcação: confirmada, sem serviço nem profissional", () => {
    const e = renderEmail(
      {
        ...base,
        kind: "booking_created",
        channel: "email",
        details: parseDetails({ times: [tomorrow], count: 1, pending: false }),
      },
      clinic,
    );
    expect(e.subject).toBe("Marcação confirmada: amanhã às 09:30");
    expect(e.text).toContain(
      "A sua marcação ficou para amanhã (quinta-feira, 03/12), às 09:30.",
    );
    expect(e.text).toContain("Morada: Rua Exemplo 1");
  });
  it("série: um só email com a lista", () => {
    const e = renderEmail(
      {
        ...base,
        kind: "booking_created",
        channel: "email",
        details: parseDetails({
          times: [tomorrow, "2026-12-10T09:30:00Z"],
          count: 3,
        }),
      },
      clinic,
    );
    expect(e.subject).toBe("Marcações confirmadas (3)");
    expect(e.text).toContain("• quinta-feira, 10/12, às 09:30");
    expect(e.text).toContain("• e mais 1");
  });
  it("pedido online por confirmar", () => {
    const e = renderEmail(
      {
        ...base,
        kind: "booking_created",
        channel: "email",
        details: parseDetails({ times: [tomorrow], pending: true }),
      },
      clinic,
    );
    expect(e.subject).toBe("Pedido de marcação: amanhã às 09:30");
    expect(e.text).toContain("A receção vai confirmar");
  });
  it("mudança com a hora antiga e cancelamento", () => {
    const changed = renderEmail(
      {
        ...base,
        kind: "booking_changed",
        channel: "email",
        details: parseDetails({
          times: ["2026-12-10T09:30:00Z"],
          old: tomorrow,
        }),
      },
      clinic,
    );
    expect(changed.text).toContain(
      "A sua marcação de quinta-feira, 03/12, às 09:30, passou para quinta-feira, 10/12, às 09:30.",
    );
    const cancelled = renderEmail(
      {
        ...base,
        kind: "booking_cancelled",
        channel: "email",
        details: parseDetails({ times: [tomorrow] }),
      },
      clinic,
    );
    expect(cancelled.subject).toBe("Marcação cancelada: amanhã às 09:30");
    expect(cancelled.text).toContain("Para marcar outra vez: telefone");
  });
});

describe("notificações na app", () => {
  it("cliente: curta e sem dados de saúde", () => {
    const p = renderPush({
      ...base,
      kind: "reminder",
      channel: "push",
      startsAt: tomorrow,
    });
    expect(p).toEqual({
      title: "Lembrete da sua consulta",
      body: "A sua consulta é amanhã às 09:30.",
      url: "/cliente",
    });
  });
  it("administrador: aviso de erro sem detalhes", () => {
    const p = renderPush({ ...base, kind: "staff_alert", channel: "push" });
    expect(p.title).toBe("Plataforma");
    expect(p.url).toBe("/definicoes/arranque#erros");
  });
  it("equipa: sem nome do cliente", () => {
    const p = renderPush({
      ...base,
      kind: "staff_booking",
      channel: "push",
      details: parseDetails({
        what: "changed",
        times: ["2026-12-10T09:30:00Z"],
        old: tomorrow,
      }),
    });
    expect(p.body).toBe(
      "Marcação online mudada de amanhã às 09:30 para qui 10/12 às 09:30.",
    );
    expect(p.body).not.toContain("Ana");
    expect(p.url).toBe("/agenda");
  });
});

describe("campanhas", () => {
  it("{nome} e espaços", () => {
    expect(fillName("Olá {nome}, temos novidades!", "Ana")).toBe(
      "Olá Ana, temos novidades!",
    );
    expect(fillName("Olá {nome}, temos novidades!", null)).toBe(
      "Olá, temos novidades!",
    );
  });
  it("SMS com link de saída, mesmo quando é comprido", () => {
    const t = campaignSmsText(
      "Olá {nome}! Promoção de Natal.",
      "Inês",
      "https://agenda.rclinicvagos.pt/sair/0123456789abcdef",
    );
    expect(t).toBe(
      "Ola Ines! Promocao de Natal. Sair: agenda.rclinicvagos.pt/sair/0123456789abcdef",
    );
    const long = campaignSmsText(
      "x".repeat(600),
      null,
      "https://agenda.rclinicvagos.pt/sair/0123456789abcdef",
    );
    expect(long.length).toBeLessThanOrEqual(459);
    expect(long.endsWith("/sair/0123456789abcdef")).toBe(true);
  });
  it("email com assunto, parágrafos e deixar de receber", () => {
    const e = renderEmail(
      {
        ...base,
        kind: "campaign",
        channel: "email",
        campaign: {
          subject: "Novidades para si, {nome}",
          body: "Linha um.\n\nLinha <dois>.",
        },
        unsubUrl: "https://agenda.rclinicvagos.pt/sair/0123456789abcdef",
      },
      clinic,
    );
    expect(e.subject).toBe("Novidades para si, Ana");
    expect(e.text).toContain(
      "Para deixar de receber: https://agenda.rclinicvagos.pt/sair/0123456789abcdef",
    );
    expect(e.html).toContain("Linha &lt;dois&gt;.");
    expect(e.html).toContain(">Deixar de receber</a>");
  });
});

describe("providersFromEnv (notificações)", () => {
  it("sem chaves VAPID: modo de teste", () => {
    expect(providersFromEnv({}).push.live).toBe(false);
    expect(
      providersFromEnv({
        VAPID_PUBLIC_KEY: "a",
        VAPID_PRIVATE_KEY: "b",
        VAPID_SUBJECT: "mailto:geral@exemplo.pt",
      }).push.live,
    ).toBe(true);
  });
});

describe("mensalidade por pagar (email)", () => {
  const now = new Date("2026-12-14T10:00:00Z");
  const base = {
    kind: "pilates_overdue" as const,
    channel: "email" as const,
    firstName: "Ana",
    startsAt: null,
    offerExpiresAt: null,
    now,
  };
  it("lê os detalhes da BD com cuidado", () => {
    expect(
      parseOverdueDetails({
        months: ["2026-12-01"],
        cents: 4000,
        online: true,
      }),
    ).toEqual({ months: ["2026-12-01"], cents: 4000, online: true });
    expect(parseOverdueDetails({ months: [], cents: 4000 })).toBeNull();
    expect(parseOverdueDetails({ months: ["x"], cents: 4000 })).toBeNull();
    expect(
      parseOverdueDetails({ months: ["2026-12-01"], cents: 0 }),
    ).toBeNull();
    expect(parseOverdueDetails(null)).toBeNull();
  });
  it("junta os meses numa frase", () => {
    expect(overdueMonthsText(["2026-12-01"])).toBe("dezembro de 2026");
    expect(overdueMonthsText(["2026-12-01", "2026-11-01"])).toBe(
      "novembro e dezembro de 2026",
    );
    expect(overdueMonthsText(["2026-12-01", "2027-01-01"])).toBe(
      "dezembro de 2026 e janeiro de 2027",
    );
  });
  it("um mês: mês e valor, sem «Pilates», sem link sem pagamentos online", () => {
    const e = renderEmail(
      {
        ...base,
        overdue: { months: ["2026-12-01"], cents: 4000, online: false },
      },
      clinic,
    );
    expect(e.subject).toBe("Rclinic — mensalidade por pagar");
    expect(e.text).toContain("Olá Ana,");
    expect(e.text).toMatch(
      /A mensalidade de dezembro de 2026 ainda não está paga \(40,00\s€\)/,
    );
    expect(e.text).toContain("Pode pagar na receção");
    expect(e.text).not.toContain("/pagamentos");
    expect(e.text).not.toMatch(/pilates|aula|fisio/i);
  });
  it("vários meses e pagamento online: total e link para pagar", () => {
    const e = renderEmail(
      {
        ...base,
        overdue: {
          months: ["2026-11-01", "2026-12-01"],
          cents: 8000,
          online: true,
        },
      },
      clinic,
    );
    expect(e.text).toMatch(
      /As mensalidades de novembro e dezembro de 2026 ainda não estão pagas \(total 80,00\s€\)/,
    );
    expect(e.text).toContain(
      "Pagar: https://agenda.rclinicvagos.pt/cliente/pagamentos",
    );
    expect(e.html).toContain(
      'href="https://agenda.rclinicvagos.pt/cliente/pagamentos"',
    );
  });
});

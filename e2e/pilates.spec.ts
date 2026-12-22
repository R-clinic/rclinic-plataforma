import { randomUUID } from "node:crypto";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { createPortalFixture, deleteClientAccount } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";
import { mainNav } from "./helpers/nav";

if (process.env.CI && !hasSupabase)
  throw new Error("Testes do Pilates precisam do Supabase local.");
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

const sb = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );

/** Dia (AAAA-MM-DD) daqui a n dias, em Lisboa. */
function lisbonDay(n: number) {
  const d = new Date(Date.now() + n * 86400000);
  return d.toLocaleDateString("sv-SE", { timeZone: "Europe/Lisbon" });
}
const isoWeekday = (day: string) =>
  ((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;

let user: TestUser | undefined;
let suffix = "";
let clientIds: string[] = [];

async function makeClient(name: string) {
  const { data, error } = await sb()
    .from("clients")
    .insert({ full_name: name })
    .select("id")
    .single();
  if (error) throw error;
  clientIds.push(data.id);
  return data.id as string;
}

async function pick(scope: Locator, name: string) {
  await scope.getByRole("textbox", { name: "Procurar cliente" }).fill(name);
  await scope.getByRole("button", { name: new RegExp(name) }).click();
}

test.afterEach(async () => {
  const admin = sb();
  // Termina lugares fixos e desliga as turmas de teste (as aulas futuras são canceladas).
  const { data: t } = await admin
    .from("class_templates")
    .select("id")
    .like("name", `%${suffix}`);
  for (const { id } of t ?? []) {
    const { data: m } = await admin
      .from("class_memberships")
      .select("id")
      .eq("template_id", id)
      .is("ends_on", null);
    for (const x of m ?? [])
      await admin.rpc("pilates_end_membership", {
        p_membership: x.id,
        p_last_day: lisbonDay(0),
      });
    await admin
      .from("class_templates")
      .update({ is_active: false })
      .eq("id", id);
  }
  // Os registos de pagamentos/reposições não se apagam: as fichas de teste ficam desativadas.
  if (clientIds.length)
    await admin
      .from("clients")
      .update({ is_active: false })
      .in("id", clientIds);
  clientIds = [];
  if (user) await deleteTestUser(user).catch(() => undefined);
  user = undefined;
});

async function createTemplate(
  page: Page,
  name: string,
  day: string,
  time: string,
) {
  await page.goto("/aulas/turmas");
  await page.getByRole("button", { name: "Nova turma" }).click();
  await page.getByRole("textbox", { name: "Nome da turma" }).fill(name);
  await page
    .getByRole("combobox", { name: "Estúdio" })
    .selectOption({ label: "Estúdio B (8 lugares)" });
  await page
    .getByRole("combobox", { name: "Dia da semana" })
    .selectOption(String(isoWeekday(day)));
  await page.getByLabel("Hora", { exact: true }).fill(time);
  await page.getByRole("textbox", { name: /^Lugares/ }).fill("2");
  await page.getByRole("button", { name: "Criar turma" }).click();
}

test("turma, lugar fixo, aula cheia e lista de espera", async ({
  page,
}, info) => {
  suffix = randomUUID().slice(0, 6);
  const [fixa, avulsa, espera] = [
    `Fixa ${suffix}`,
    `Avulsa ${suffix}`,
    `Espera ${suffix}`,
  ];
  for (const n of [fixa, avulsa, espera]) await makeClient(n);
  user = await signInAsNewStaff(page, "admin");

  // Dia e hora diferentes em cada projeto (correm ao mesmo tempo no mesmo estúdio).
  const day = lisbonDay(info.project.name === "desktop" ? 3 : 4);
  const name = `Pilates e2e ${suffix}`;
  await createTemplate(
    page,
    name,
    day,
    info.project.name === "desktop" ? "21:00" : "21:30",
  );
  await expect(page.getByText("Turma criada")).toBeVisible();

  const turma = page
    .getByRole("list", { name: "Turmas" })
    .getByRole("listitem")
    .filter({ hasText: name })
    .first();
  await turma.getByRole("button", { name: "Alunos fixos" }).click();
  await pick(turma, fixa);
  await turma.getByRole("button", { name: "Dar lugar fixo" }).click();
  await expect(page.getByTestId("members-result")).toContainText(
    "Lugar fixo criado",
  );
  // Primeiro lugar fixo: a mensalidade cria-se sozinha com o preço da tabela.
  await expect(page.getByTestId("members-result")).toContainText(
    "Mensalidade 1×/semana criada",
  );
  await expect(
    turma.getByRole("list", { name: `Alunos fixos de ${name}` }),
  ).toContainText(fixa);

  await page.goto(`/aulas?semana=${day}`);
  const card = page.getByRole("link", { name: new RegExp(name) });
  await expect(card).toContainText("1/2");
  await card.click();
  await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
  const inscritos = page.getByRole("list", { name: "Inscritos" });
  await expect(inscritos).toContainText(fixa);
  await expect(inscritos).toContainText("Fixo");

  await pick(page.getByRole("region", { name: "Juntar aluno" }), avulsa);
  await page.getByRole("button", { name: "Inscrever" }).click();
  await expect(page.getByTestId("session-result")).toHaveText("Inscrito.");
  await expect(inscritos).toContainText(avulsa);

  const cheia = page.getByRole("region", {
    name: "Aula cheia — lista de espera",
  });
  await pick(cheia, espera);
  await cheia.getByRole("button", { name: "Pôr na lista de espera" }).click();
  await expect(
    page.getByRole("list", { name: "Lista de espera" }),
  ).toContainText(`${espera} À espera`);

  // A avulsa desmarca com antecedência → vaga oferecida ao 1.º da lista.
  page.once("dialog", (d) => d.accept());
  await inscritos
    .getByRole("listitem")
    .filter({ hasText: avulsa })
    .getByRole("button", { name: "Desmarcar" })
    .click();
  await expect(page.getByTestId("session-result")).toContainText(
    "Desmarcado a tempo",
  );
  await expect(
    page.getByRole("list", { name: "Lista de espera" }),
  ).toContainText("Vaga oferecida");
  await page.getByRole("button", { name: "Aceitar vaga" }).click();
  await expect(inscritos).toContainText(espera);
});

test("mensalidade criada e paga", async ({ page }) => {
  suffix = randomUUID().slice(0, 6);
  const nome = `Mensal ${suffix}`;
  await makeClient(nome);
  user = await signInAsNewStaff(page, "admin");
  await page.goto("/aulas/mensalidades");
  const nova = page.getByRole("region", { name: "Nova mensalidade" });
  await pick(nova, nome);
  await nova.getByRole("textbox", { name: "Preço por mês (€)" }).fill("40,00");
  await nova.getByRole("button", { name: "Criar mensalidade" }).click();
  await expect(page.getByTestId("plan-result")).toHaveText(
    "Mensalidade criada.",
  );

  const row = page
    .getByRole("list", { name: "Mensalidades" })
    .getByRole("listitem")
    .filter({ hasText: nome });
  await expect(row).toContainText("Em falta");
  await row
    .getByRole("combobox", { name: `Como pagou ${nome}` })
    .selectOption("mbway");
  await row.getByRole("button", { name: "Registar pagamento" }).click();
  await expect(row).toContainText("Pago 40,00 €");
});

test("a instrutora vê as aulas mas não as mensalidades", async ({ page }) => {
  suffix = randomUUID().slice(0, 6);
  user = await signInAsNewStaff(page, "pilates_instructor");
  await (await mainNav(page)).getByRole("link", { name: "Pilates" }).click();
  const tabs = page.getByRole("navigation", { name: "Pilates" });
  await expect(tabs.getByRole("link", { name: "Aulas" })).toBeVisible();
  await expect(tabs.getByRole("link", { name: "Mensalidades" })).toHaveCount(0);
  await page.goto("/aulas/mensalidades");
  await expect(
    page.getByText("Não tens permissão para ver os pagamentos."),
  ).toBeVisible();
});

test("segundo lugar fixo: a receção confirma a nova mensalidade", async ({
  page,
}, info) => {
  suffix = randomUUID().slice(0, 6);
  const aluna = `Duas ${suffix}`;
  await makeClient(aluna);
  user = await signInAsNewStaff(page, "admin");
  // Dias diferentes do outro teste; horas diferentes em cada projeto.
  const time = info.project.name === "desktop" ? "20:00" : "21:00";
  const [a, b] = [`PA e2e ${suffix}`, `PB e2e ${suffix}`];
  await createTemplate(page, a, lisbonDay(5), time);
  await expect(page.getByText("Turma criada")).toBeVisible();
  await createTemplate(page, b, lisbonDay(6), time);
  await expect(page.getByText("Turma criada")).toBeVisible();

  const turma = (n: string) =>
    page
      .getByRole("list", { name: "Turmas" })
      .getByRole("listitem")
      .filter({ hasText: n })
      .first();
  await turma(a).getByRole("button", { name: "Alunos fixos" }).click();
  await pick(turma(a), aluna);
  await turma(a).getByRole("button", { name: "Dar lugar fixo" }).click();
  await expect(turma(a).getByTestId("members-result")).toContainText(
    "Mensalidade 1×/semana criada (40,00 €)",
  );
  await expect(turma(a).getByTestId("plan-suggestion")).toHaveCount(0);

  await turma(b).getByRole("button", { name: "Alunos fixos" }).click();
  await pick(turma(b), aluna);
  await turma(b).getByRole("button", { name: "Dar lugar fixo" }).click();
  const box = turma(b).getByTestId("plan-suggestion");
  await expect(box).toContainText(
    `${aluna} passa a ter 2 lugares fixos. Mudar a mensalidade de 1×/semana para Mensalidade 2×/semana?`,
  );
  await expect(
    box.getByRole("textbox", { name: "Preço por mês (€)" }),
  ).toHaveValue("60,00");
  // Preço especial: pede o motivo.
  await box.getByRole("textbox", { name: "Preço por mês (€)" }).fill("55,00");
  await box
    .getByRole("textbox", { name: "Motivo do preço especial" })
    .fill("Família");
  await box.getByRole("button", { name: "Mudar mensalidade" }).click();
  await expect(box.getByTestId("plan-suggestion-result")).toContainText(
    "Mensalidade mudada a partir de",
  );

  // Termina o segundo lugar: propõe voltar a 1×/semana.
  page.once("dialog", (d) => d.accept());
  await turma(b)
    .getByRole("list", { name: `Alunos fixos de ${b}` })
    .getByRole("button", { name: "Terminar lugar" })
    .click();
  await expect(turma(b).getByTestId("plan-suggestion")).toContainText(
    "Mudar a mensalidade de 2×/semana para Mensalidade 1×/semana?",
  );
  await turma(b).getByRole("button", { name: "Manter como está" }).click();
  await expect(turma(b).getByTestId("plan-suggestion")).toHaveCount(0);
});

test("agenda do Pilates e bloco na agenda geral", async ({ page }) => {
  suffix = randomUUID().slice(0, 6);
  user = await signInAsNewStaff(page, "admin");
  // Turma de exemplo do seed: terça às 9:00 com a Sofia (que também tem agenda).
  let tuesday = lisbonDay(1);
  for (let i = 1; isoWeekday(tuesday) !== 2; i++) tuesday = lisbonDay(1 + i);

  await page.goto(`/aulas?vista=dia&dia=${tuesday}&por=instrutor`);
  const sofia = page.getByRole("group", { name: "Aulas: Sofia" });
  const aula = sofia
    .getByTestId("pilates-class")
    .filter({ hasText: "Pilates terça 9h" });
  await expect(aula).toContainText("09:00");
  await expect(aula).toContainText(/\d+\/\d+/);
  await page
    .getByRole("navigation", { name: "Vista das aulas" })
    .getByRole("link", { name: "Salas" })
    .click();
  await expect(
    page.getByRole("group", { name: "Aulas: Estúdio B" }),
  ).toBeVisible();
  await page
    .getByRole("group", { name: "Aulas: Estúdio B" })
    .getByTestId("pilates-class")
    .filter({ hasText: "Pilates terça 9h" })
    .click();
  await expect(
    page.getByRole("heading", { level: 2, name: "Pilates terça 9h" }),
  ).toBeVisible();

  // Agenda geral: só um bloco cinzento "Pilates", sem alunos.
  await page.goto(`/agenda?vista=dia&data=${tuesday}`);
  await expect(page.getByTestId("pilates-block").first()).toHaveText("Pilates");
});

test("preçário do Pilates e pagamento com artigo na Caixa", async ({
  page,
}) => {
  suffix = randomUUID().slice(0, 6);
  const nome = `Experimental ${suffix}`;
  await makeClient(nome);
  user = await signInAsNewStaff(page, "admin");

  await page.goto("/definicoes/precos-pilates");
  const artigos = page.getByRole("list", { name: "Artigos do Pilates" });
  await expect(
    artigos.getByRole("form", { name: "Editar Mensalidade 2×/semana" }),
  ).toBeVisible();
  await expect(
    artigos
      .getByRole("form", { name: "Editar Mensalidade 2×/semana" })
      .getByRole("textbox", { name: "Preço (€)" }),
  ).not.toHaveValue("");

  await page.goto("/aulas/mensalidades");
  const outro = page.getByRole("region", { name: /Outro pagamento/ });
  await pick(outro, nome);
  const artigo = outro.getByRole("combobox", { name: "Artigo" });
  const value = await artigo
    .locator("option", { hasText: "Aula experimental" })
    .getAttribute("value");
  await artigo.selectOption(value!);
  await expect(
    outro.getByRole("textbox", { name: "Valor (€)" }),
  ).not.toHaveValue("");
  await outro.getByRole("button", { name: "Registar" }).click();
  await expect(page.getByTestId("other-payment-result")).toContainText(
    "Pagamento registado",
  );
  await expect(
    page.getByRole("region", { name: "Últimos pagamentos" }),
  ).toContainText(`${nome} · Aula experimental`);

  // Na Caixa aparece com o nome do artigo, por faturar (botão "Registar fatura").
  await page.goto("/caixa");
  await expect(
    page.getByRole("row").filter({ hasText: nome }).first(),
  ).toContainText("Aula experimental");
  await expect(
    page.getByRole("row").filter({ hasText: nome }).first(),
  ).toContainText("Registar fatura");
});

/** Dia 1 do mês, n meses a partir deste (AAAA-MM-01), em Lisboa. */
function monthStart(n: number) {
  const [y, m] = lisbonDay(0).split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 10);
}

async function makePlan(clientId: string, startsOn: string) {
  const admin = sb();
  const { data: product } = await admin
    .from("pilates_products")
    .select("id, price_cents")
    .eq("kind", "monthly")
    .eq("classes_per_week", 1)
    .eq("is_active", true)
    .single();
  const { data, error } = await admin
    .from("pilates_plans")
    .insert({
      client_id: clientId,
      classes_per_week: 1,
      monthly_price_cents: product!.price_cents!,
      product_id: product!.id,
      starts_on: startsOn,
    })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

test("vários meses: pagar de uma vez, dívida na ficha e na Caixa", async ({
  page,
}) => {
  suffix = randomUUID().slice(0, 6);
  const nome = `Meses ${suffix}`;
  const id = await makeClient(nome);
  // Mensalidade desde há 3 meses, nada pago.
  await makePlan(id, monthStart(-3));
  user = await signInAsNewStaff(page, "admin");

  // Vista de vários meses (começa 2 meses antes deste): os 2 meses passados em dívida.
  await page.goto("/aulas/mensalidades?vista=meses");
  const linha = page.getByRole("row").filter({ hasText: nome });
  await expect(linha.getByText("Em dívida").first()).toBeVisible();
  await linha.getByRole("button", { name: `Pagar meses de ${nome}` }).click();
  const form = page.getByRole("form", { name: `Pagar meses de ${nome}` });
  await form
    .getByRole("combobox", { name: "Como pagou" })
    .selectOption("mbway");
  await form.getByRole("button", { name: /^Registar \d+ m/ }).click();
  await expect(page.getByTestId("pay-months-result")).toContainText(
    "meses pagos",
  );
  await expect(linha.getByText("Pago").first()).toBeVisible();
  await expect(linha.getByText("Em dívida")).toHaveCount(0);

  // O mês mais antigo (fora da vista) continua em dívida: aparece na ficha.
  await page.goto(`/clientes/${id}?separador=conta`);
  await expect(page.getByTestId("client-debt")).toContainText("Em dívida");
  const lista = page.getByRole("list", { name: "Mensalidades em dívida" });
  await expect(lista.getByRole("listitem")).toHaveCount(1);
  await page.getByRole("button", { name: "Pagar mensalidades" }).click();
  await page
    .getByRole("form", { name: "Pagar mensalidades" })
    .getByRole("button", { name: /^Registar 1 mês/ })
    .click();
  // Sem dívidas o bloco desaparece: a confirmação fica no topo da conta.
  await expect(page.getByTestId("account-result")).toContainText("1 mês pago");
  await expect(page.getByTestId("client-debt")).toContainText("Sem dívida");

  // Na Caixa: um recebimento por mês, com o nome e o mês, por faturar.
  await page.goto("/caixa");
  await expect(
    page.getByRole("row").filter({ hasText: nome }).first(),
  ).toContainText("Mensalidade 1×/semana ·");
});

test("área de cliente: a minha mensalidade", async ({ page }) => {
  const portal = await createPortalFixture();
  const email = `mensal-${randomUUID().slice(0, 8)}@teste.pt`;
  const password = "ClienteTeste2026";
  let planId: string | undefined;
  try {
    await sb().auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: "Aluna Portal",
        phone: "+351912000333",
        birth_date: "1990-01-01",
      },
    });
    await page.goto("/cliente/entrar");
    await page
      .getByRole("button", { name: "Prefiro entrar com palavra-passe" })
      .click();
    await page.getByRole("textbox", { name: "Email", exact: true }).fill(email);
    await page.locator("input[name=password]:visible").fill(password);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await page.getByRole("button", { name: "Continuar", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: /Olá, Aluna/ }),
    ).toBeVisible();

    const { data: c } = await sb()
      .from("clients")
      .select("id")
      .eq("email", email)
      .single();
    planId = await makePlan(c!.id, monthStart(-1));

    await page.goto("/cliente/pilates");
    const card = page.getByRole("region", { name: "A minha mensalidade" });
    await expect(card).toContainText("Mensalidade 1×/semana");
    await expect(card).toContainText("por mês");
    await expect(card.getByRole("list", { name: "Meses" })).toContainText(
      "Em atraso",
    );
  } finally {
    if (planId) await sb().from("pilates_plans").delete().eq("id", planId);
    await deleteClientAccount(email);
    await portal.cleanup();
  }
});

test("hora livre na agenda do Pilates: aula só nesse dia e turma nova", async ({
  page,
}, info) => {
  suffix = randomUUID().slice(0, 6);
  user = await signInAsNewStaff(page, "admin");
  // Sábado (computador) ou domingo (telemóvel), numa semana ao acaso depois das 8 semanas
  // que as turmas geram: sem aulas do seed nem aulas canceladas de corridas anteriores.
  const want = info.project.name === "desktop" ? 6 : 7;
  const from = 70 + Math.floor(Math.random() * 40) * 7;
  let day = lisbonDay(from);
  for (let i = from + 1; isoWeekday(day) !== want; i++) day = lisbonDay(i);

  const clickAt = async (hour: number) => {
    const col = page.locator(
      `[data-testid="pilates-column"][data-day="${day}"]`,
    );
    const start = Number(await col.getAttribute("data-start-min"));
    const px = Number(await col.getAttribute("data-px-per-min"));
    await col.click({ position: { x: 12, y: (hour * 60 - start) * px + 4 } });
    return page.getByTestId("pilates-slot-menu");
  };

  await page.goto(`/aulas?semana=${day}`);
  let menu = await clickAt(15);
  await expect(menu).toContainText("15:00");
  await menu.getByRole("menuitem", { name: /Aula só neste dia/ }).click();
  const form = page.getByTestId("single-session-form");
  await expect(form.getByLabel("Dia")).toHaveValue(day);
  await expect(form.getByLabel("Hora")).toHaveValue("15:00");
  await form
    .getByRole("combobox", { name: "Estúdio" })
    .selectOption({ label: "Estúdio B (8 lugares)" });
  await expect(form.getByRole("textbox", { name: /^Lugares/ })).toHaveValue(
    "8",
  );
  await form.getByRole("button", { name: "Criar aula" }).click();
  await page.waitForURL(/\/aulas\/aula\//);
  const sessionId = page.url().split("/aulas/aula/")[1].split(/[?#]/)[0];
  try {
    await page.goto(`/aulas?semana=${day}`);
    const card = page
      .locator(`[data-testid="pilates-column"][data-day="${day}"]`)
      .getByTestId("pilates-class");
    await expect(card).toContainText("15:00");
    await expect(card).toContainText("0/8");

    // Turma nova a partir da hora livre: dia da semana e hora já escolhidos.
    menu = await clickAt(17);
    await menu.getByRole("menuitem", { name: /Criar turma aqui/ }).click();
    await expect(page.getByLabel("Hora", { exact: true })).toHaveValue("17:00");
    await expect(
      page.getByRole("combobox", { name: "Dia da semana" }),
    ).toHaveValue(String(want));
    await expect(
      page.getByRole("textbox", { name: "Nome da turma" }),
    ).toHaveValue(want === 6 ? "Pilates sábado 17h" : "Pilates domingo 17h");
    await page
      .getByRole("textbox", { name: "Nome da turma" })
      .fill(`Pilates hora livre ${suffix}`);
    await page
      .getByRole("combobox", { name: "Estúdio" })
      .selectOption({ label: "Estúdio B (8 lugares)" });
    await page.getByRole("button", { name: "Criar turma" }).click();
    await expect(page.getByText("Turma criada")).toBeVisible();
  } finally {
    await sb().rpc("pilates_cancel_session", {
      p_session: sessionId,
      p_reason: "Teste",
    });
  }
});

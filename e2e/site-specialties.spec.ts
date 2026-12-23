import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  admin,
  createPortalFixture,
  deleteClientAccount,
  type PortalFixture,
} from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase)
  throw new Error("Testes do site precisam do Supabase local.");
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

let user: TestUser | undefined;
let suffix = "";
let fx: PortalFixture | undefined;
let email = "";
test.afterEach(async () => {
  if (suffix)
    await admin().from("site_highlights").delete().like("title", `%${suffix}`);
  if (user) await deleteTestUser(user);
  if (email) await deleteClientAccount(email);
  if (fx) await fx.cleanup();
  user = undefined;
  suffix = "";
  email = "";
  fx = undefined;
});

test("página de cada especialidade, «O que nos distingue» e dados para o Google", async ({
  page,
}) => {
  await page.goto("/");
  const highlights = page.getByRole("region", { name: "O que nos distingue" });
  await expect(
    highlights.getByRole("heading", { name: "Avaliar antes de tratar" }),
  ).toBeVisible();

  // Dados para o Google e pré-visualização ao partilhar.
  const ld = await page
    .locator('script[type="application/ld+json"]')
    .first()
    .textContent();
  expect(JSON.parse(ld ?? "{}")["@type"]).toBe("MedicalClinic");
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    /\/brand\/partilha\.png$/,
  );

  await page
    .getByRole("region", { name: "Especialidades" })
    .getByRole("link", { name: "Saber mais sobre Fisioterapia" })
    .click();
  await expect(page).toHaveURL(/\/especialidades\/fisioterapia$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Fisioterapia" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Como trabalhamos" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Em que podemos ajudar" }),
  ).toBeVisible();
  await expect(page.getByTestId("specialty-book")).toHaveAttribute(
    "href",
    /\/cliente\/marcar\?especialidade=fisioterapia$/,
  );
  await expect(page).toHaveTitle("Fisioterapia em Vagos — Rclinic");

  // Outras especialidades a partir daqui.
  await page
    .getByRole("navigation", { name: "Outras especialidades" })
    .getByRole("link", { name: "Terapia da fala" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Terapia da fala" }),
  ).toBeVisible();

  // O Pilates tem página própria; endereço desconhecido = página não encontrada.
  await page.goto("/especialidades/pilates");
  await expect(page).toHaveURL(/\/pilates$/);
  // (Com a página já a ser enviada o código fica 200; o Next marca-a «noindex».)
  await page.goto("/especialidades/nao-existe");
  await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute(
    "content",
    /noindex/,
  );
  await expect(
    page.getByRole("heading", { name: "Página não encontrada" }),
  ).toBeVisible();

  // Mapa do site com as páginas novas.
  const sitemap = await (await page.request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/especialidades/fisioterapia");
  expect(sitemap).not.toContain("/especialidades/pilates");
});

test("o administrador muda «O que nos distingue» e o site atualiza", async ({
  page,
}) => {
  suffix = randomUUID().slice(0, 6);
  user = await signInAsNewStaff(page, "admin");
  await page.goto("/definicoes/site");
  const box = page.getByRole("region", { name: "O que nos distingue" });
  await box.getByRole("button", { name: "+ Acrescentar ponto" }).click();
  const form = box.getByTestId("highlight-form");
  await form.getByRole("textbox", { name: "Título" }).fill(`Ponto ${suffix}`);
  await form
    .getByRole("textbox", { name: "Texto" })
    .fill("Um texto curto e factual.");
  await form.getByRole("button", { name: "Acrescentar" }).click();
  const row = box.getByTestId("highlight-row").filter({ hasText: suffix });
  await expect(row).toBeVisible();

  await page.goto("/");
  await expect(
    page.getByTestId("site-highlights").getByText(`Ponto ${suffix}`),
  ).toBeVisible();

  // Desligar (não se apaga): sai do site.
  await page.goto("/definicoes/site");
  await row.getByRole("button", { name: "Mudar" }).click();
  await box
    .getByTestId("highlight-form")
    .getByRole("checkbox", { name: "Mostrar no site" })
    .uncheck();
  await box
    .getByTestId("highlight-form")
    .getByRole("button", { name: "Guardar" })
    .click();
  await expect(row.getByText("Desligado")).toBeVisible();
  await page.goto("/");
  await expect(page.getByTestId("site-highlights")).toBeVisible();
  await expect(page.getByText(`Ponto ${suffix}`)).toHaveCount(0);
});

test("«Marcar fisioterapia» no site: entra e continua com os serviços da especialidade", async ({
  page,
}) => {
  fx = await createPortalFixture();
  email = `site-marca-${randomUUID().slice(0, 8)}@teste.pt`;
  const password = "ClienteTeste2026";
  const { error } = await admin().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      full_name: `Cliente ${fx.suffix}`,
      phone: "+351912000444",
      birth_date: "1990-01-01",
    },
  });
  if (error) throw error;

  await page.goto("/especialidades/fisioterapia");
  await page.getByTestId("specialty-book").click();
  await expect(page).toHaveURL(/\/cliente\/entrar/);
  await page
    .getByRole("button", { name: "Prefiro entrar com palavra-passe" })
    .click();
  await page.getByRole("textbox", { name: "Email", exact: true }).fill(email);
  await page.locator("input[name=password]:visible").fill(password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.getByRole("button", { name: "Continuar", exact: true }).click();

  await expect(page.getByTestId("continue-booking")).toContainText(
    "fisioterapia",
  );
  await page.getByRole("link", { name: "Continuar a marcar" }).click();
  await expect(page.getByTestId("booking-discipline")).toContainText(
    "Fisioterapia",
  );
  const services = page
    .getByRole("radiogroup", { name: "Serviço" })
    .getByRole("radio");
  await expect(services.filter({ hasText: fx.serviceName })).toBeVisible();
  for (const text of await services.allTextContents())
    expect(text).toContain("Fisioterapia");
  await page.getByRole("button", { name: "Ver todos os serviços" }).click();
  await expect(page.getByTestId("booking-discipline")).toHaveCount(0);

  // Já chegou à página de marcar: o aviso «Continuar a marcar» desaparece.
  await page.goto("/cliente");
  await expect(
    page.getByRole("heading", { name: "Olá, Cliente" }),
  ).toBeVisible();
  await expect(page.getByTestId("continue-booking")).toHaveCount(0);
});

test("profissionais na página da especialidade e «Marcar com …»", async ({
  page,
  browser,
  baseURL,
}) => {
  fx = await createPortalFixture();
  user = await signInAsNewStaff(page, "admin");
  const bio = `Licenciada em Fisioterapia. Formação ${fx.suffix}.`;

  await page.goto("/definicoes/site");
  const row = page
    .getByRole("list", { name: "Equipa no site" })
    .getByRole("listitem")
    .filter({ hasText: fx.staffName });
  await row.getByRole("checkbox").first().check();
  await row
    .getByRole("textbox", { name: `Função de ${fx.staffName} no site` })
    .fill("Fisioterapeuta");
  await row
    .getByRole("textbox", { name: "Apresentação na página da especialidade" })
    .fill(bio);
  await row.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(row.getByText("Guardado.")).toBeVisible();

  await page.goto("/especialidades/fisioterapia");
  const card = page
    .getByTestId("professional-card")
    .filter({ hasText: fx.staffName });
  await card.scrollIntoViewIfNeeded();
  await expect(card).toContainText(bio);
  const link = card.getByTestId("book-with");
  await expect(link).toHaveText(`Marcar com ${fx.staffName.split(" ")[0]}`);
  await expect(link).toHaveAttribute(
    "href",
    new RegExp(`especialidade=fisioterapia&profissional=${fx.staffId}$`),
  );

  // Um cliente (noutro navegador): entra e chega à marcação já com a pessoa escolhida.
  email = `site-com-${randomUUID().slice(0, 8)}@teste.pt`;
  const password = "ClienteTeste2026";
  const { error } = await admin().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      full_name: `Cliente ${fx.suffix}`,
      phone: "+351912000445",
      birth_date: "1990-01-01",
    },
  });
  if (error) throw error;
  const ctx = await browser.newContext({ baseURL });
  const client = await ctx.newPage();
  await client.goto(
    `/cliente/marcar?especialidade=fisioterapia&profissional=${fx.staffId}`,
  );
  await expect(client).toHaveURL(/\/cliente\/entrar/);
  await client
    .getByRole("button", { name: "Prefiro entrar com palavra-passe" })
    .click();
  await client.getByRole("textbox", { name: "Email", exact: true }).fill(email);
  await client.locator("input[name=password]:visible").fill(password);
  await client.getByRole("button", { name: "Entrar", exact: true }).click();
  await client.getByRole("button", { name: "Continuar", exact: true }).click();
  await client.getByRole("link", { name: "Continuar a marcar" }).click();
  await expect(client.getByTestId("booking-discipline")).toContainText(
    `com ${fx.staffName}`,
  );
  await client
    .getByRole("radiogroup", { name: "Serviço" })
    .getByRole("radio", { name: new RegExp(fx.serviceName) })
    .click();
  await expect(
    client
      .getByRole("radiogroup", { name: "Profissional" })
      .getByRole("radio", { name: fx.staffName }),
  ).toHaveAttribute("aria-checked", "true");
  await ctx.close();
});

test("«Próxima vaga online» na página da especialidade", async ({ page }) => {
  fx = await createPortalFixture();
  await page.goto("/especialidades/fisioterapia");
  const slot = page.getByTestId("next-slot");
  await expect(slot).toContainText("Próxima vaga online:");
  await expect(
    slot.getByRole("link", { name: "Ver horas livres" }),
  ).toHaveAttribute("href", /\/cliente\/marcar\?especialidade=fisioterapia$/);
  // (Portal fechado = nada: testado na base de dados, 345_site_next_slot.)
});

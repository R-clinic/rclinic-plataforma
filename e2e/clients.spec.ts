import { expect, test, type Page } from "@playwright/test";
import {
  createAgendaFixture,
  openAppointment,
  type AgendaFixture,
} from "./helpers/agenda";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error(
    "Testes de clientes precisam do Supabase local (variáveis em falta no CI).",
  );
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

let fx: AgendaFixture;
let user: TestUser | undefined;

test.beforeEach(async () => {
  fx = await createAgendaFixture();
});
test.afterEach(async () => {
  await fx.cleanup();
  if (user) await deleteTestUser(user);
  user = undefined;
});

/** Campo de texto visível pelo nome (o Next guarda páginas antigas escondidas). */
const box = (page: Page, name: string) =>
  page.getByRole("textbox", { name, exact: true });

test("criar um cliente: erros explicados, depois guardado e encontrado na pesquisa", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await page.getByRole("link", { name: "Clientes" }).click();
  await expect(page.getByRole("heading", { name: "Clientes" })).toBeVisible();
  await page.getByRole("link", { name: "Novo cliente" }).click();

  const name = `Ana Nova ${fx.suffix}`;
  await box(page, "Nome completo").fill(name);
  await box(page, "Telemóvel").fill("93 111 22 33");
  await box(page, "NIF").fill("123456780"); // algarismo de controlo errado
  await box(page, "Código postal").fill("3840");
  await page.getByRole("button", { name: "Criar cliente" }).click();
  await expect(page.getByTestId("client-form-error")).toHaveText(
    "Corrige os campos assinalados.",
  );
  await expect(
    page.getByText("NIF inválido (confirma os 9 algarismos)."),
  ).toBeVisible();
  await expect(page.getByText("Formato 0000-000.")).toBeVisible();

  await box(page, "NIF").fill("123456789");
  await box(page, "Código postal").fill("3840385");
  await box(page, "Localidade").fill("Vagos");
  await page.getByRole("button", { name: "Criar cliente" }).click();

  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Ficha guardada.");
  const data = page.getByRole("region", { name: "Dados da ficha" });
  await expect(data).toContainText("+351931112233");
  await expect(data).toContainText("123456789");
  await expect(data).toContainText("3840-385 Vagos");

  // Encontrar pelo telemóvel escrito de outra forma
  await page.getByRole("link", { name: "← Clientes" }).click();
  await page
    .getByRole("searchbox", { name: "Procurar clientes" })
    .fill("931112233");
  await page.getByRole("button", { name: "Procurar" }).click();
  await expect(
    page
      .getByRole("list", { name: "Lista de clientes" })
      .getByRole("link", { name: new RegExp(name) }),
  ).toBeVisible();
});

test("aviso de ficha duplicada (mesmo telemóvel) e guardar na mesma", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto("/clientes/novo");
  await box(page, "Nome completo").fill(`Irmão ${fx.suffix}`);
  await box(page, "Telemóvel").fill(fx.clientPhone); // o do cliente do fixture
  await page.getByRole("button", { name: "Criar cliente" }).click();
  const err = page.getByTestId("client-form-error");
  await expect(err).toContainText("Já existe uma ficha com dados iguais.");
  await expect(err.getByRole("link", { name: fx.clientName })).toBeVisible();
  await expect(err).toContainText("mesmo telemóvel");
  await page
    .getByRole("button", { name: "É outra pessoa — guardar na mesma" })
    .click();
  await expect(
    page.getByRole("heading", { name: `Irmão ${fx.suffix}` }),
  ).toBeVisible();
});

test("editar, desativar e reativar a ficha; marcações aparecem na ficha", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/clientes?q=${encodeURIComponent(fx.clientName)}`);
  await page.getByRole("link", { name: new RegExp(fx.clientName) }).click();
  await expect(
    page.getByRole("heading", { name: fx.clientName }),
  ).toBeVisible();
  // As duas marcações do fixture (hoje às 10:00 e 14:00), no separador Marcações
  await page.getByRole("link", { name: "Marcações", exact: true }).click();
  const all = page
    .getByRole("region", { name: "Próximas marcações" })
    .or(page.getByRole("region", { name: "Últimas marcações" }));
  await expect(all.getByRole("listitem")).toHaveCount(2);

  await page.getByRole("link", { name: "Editar" }).click();
  await box(page, "Localidade").fill("Ílhavo");
  await box(page, "Observação na agenda").fill("Prefere de manhã");
  await page.getByRole("combobox", { name: "Sexo" }).selectOption("female");
  await box(page, "Profissão").fill("Professora");
  await page.getByRole("button", { name: "Guardar alterações" }).click();
  await expect(page.getByRole("status")).toHaveText("Ficha guardada.");
  await expect(
    page.getByRole("region", { name: "Dados da ficha" }),
  ).toContainText("Ílhavo");
  await expect(
    page.getByRole("region", { name: "Dados da ficha" }),
  ).toContainText("Observação na agendaPrefere de manhã");
  await expect(
    page.getByRole("region", { name: "Dados da ficha" }),
  ).toContainText("SexoFeminino");
  await expect(
    page.getByRole("region", { name: "Dados da ficha" }),
  ).toContainText("ProfissãoProfessora");

  await page.getByRole("button", { name: "Desativar ficha" }).click();
  await page.getByRole("button", { name: "Sim, desativar" }).click();
  await expect(page.getByText("Ficha desativada")).toBeVisible();

  await page.goto(`/clientes?q=${encodeURIComponent(fx.clientName)}`);
  await expect(page.getByText("Nenhum cliente encontrado.")).toBeVisible();
  // A troca para "desativados" mantém a pesquisa
  await page.getByRole("link", { name: "Ver clientes desativados" }).click();
  await expect(page).toHaveURL(/estado=inativos/);
  await expect(
    page.getByRole("searchbox", { name: "Procurar clientes" }),
  ).toHaveValue(fx.clientName);
  await page.getByRole("link", { name: new RegExp(fx.clientName) }).click();
  await page.getByRole("button", { name: "Reativar ficha" }).click();
  await expect(page.getByText("Ficha desativada")).toBeHidden();
});

test("profissional de saúde: vê as fichas mas não as altera", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "clinician");
  await page.goto(`/clientes?q=${encodeURIComponent(fx.clientName)}`);
  await expect(page.getByRole("link", { name: "Novo cliente" })).toHaveCount(0);
  await page.getByRole("link", { name: new RegExp(fx.clientName) }).click();
  await expect(
    page.getByRole("heading", { name: fx.clientName }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Editar" })).toHaveCount(0);
  await page.goto("/clientes/novo");
  await expect(
    page.getByText("Não tens permissão para criar fichas de clientes."),
  ).toBeVisible();
});

test("da marcação na agenda para a ficha do cliente", async ({ page }) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await page
    .getByRole("region", { name: fx.staffName })
    .getByRole("button", { name: new RegExp(`10:00.*${fx.clientName}`) })
    .click();
  await openAppointment(page);
  await page.getByRole("link", { name: "Abrir ficha do cliente" }).click();
  await expect(page).toHaveURL(/\/clientes\/[0-9a-f-]{36}$/);
  await expect(
    page.getByRole("heading", { name: fx.clientName }),
  ).toBeVisible();
});

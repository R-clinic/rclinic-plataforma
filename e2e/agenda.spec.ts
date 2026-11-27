import { expect, test } from "@playwright/test";
import { createAgendaFixture, type AgendaFixture } from "./helpers/agenda";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error(
    "Testes da agenda precisam do Supabase local (variáveis em falta no CI).",
  );
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

let fx: AgendaFixture;
let user: TestUser | undefined;

test.beforeEach(async () => {
  fx = await createAgendaFixture();
});
test.afterEach(async () => {
  // Primeiro as marcações (referem quem as criou), depois o utilizador.
  await fx.cleanup();
  if (user) await deleteTestUser(user);
  user = undefined;
});

test("receção: vê o dia, abre a marcação e marca que o cliente chegou", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);

  const column = page.getByRole("region", { name: fx.staffName });
  await expect(column).toBeVisible();
  const card = column.getByRole("button", {
    name: new RegExp(`10:00.*${fx.clientName}`),
  });
  await expect(card).toBeVisible();

  await card.click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: fx.clientName }),
  ).toBeVisible();
  await expect(dialog.getByTestId("appt-status")).toHaveText("Confirmada");

  await dialog.getByRole("button", { name: "Chegou" }).click();
  await expect(dialog.getByTestId("appt-status")).toHaveText("Chegou");

  await dialog
    .getByLabel("Nota interna (só a equipa vê; nada clínico aqui)")
    .fill("Trazer exames");
  await dialog.getByRole("button", { name: "Guardar nota" }).click();
  await expect(dialog.getByText("Nota guardada.")).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(
    column.getByRole("button", { name: new RegExp(`10:00.*${fx.clientName}`) }),
  ).toContainText("✓");
});

test("receção: cancelar liberta a hora (a marcação sai da agenda)", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  const column = page.getByRole("region", { name: fx.staffName });
  await column
    .getByRole("button", { name: new RegExp(`14:00.*${fx.clientName}`) })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByTestId("appt-status")).toHaveText("Por confirmar");
  await dialog.getByRole("button", { name: "Cancelar marcação" }).click();
  await dialog.getByRole("button", { name: "Sim, cancelar" }).click();
  await expect(dialog.getByText("Esta marcação está cancelada.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    column.getByRole("button", { name: new RegExp(`14:00.*${fx.clientName}`) }),
  ).toHaveCount(0);
});

test("vistas de semana e mês, intervalos e menu de colaboradores", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=semana&data=${fx.day}`);
  await expect(
    page.getByRole("button", { name: new RegExp(`10:00.*${fx.clientName}`) }),
  ).toBeVisible();

  // Intervalo de 15 minutos mostra 10:15 na régua
  await page
    .getByRole("group", { name: "Intervalo" })
    .getByRole("button", { name: "15 min" })
    .click();
  await expect(page).toHaveURL(/intervalo=15/);
  await expect(page.getByText("10:15", { exact: true }).first()).toBeVisible();

  // Mês: etiqueta com o nome do profissional e o número de marcações
  await page
    .getByRole("group", { name: "Período" })
    .getByRole("button", { name: "Mês" })
    .click();
  await expect(page).toHaveURL(/vista=mes/);
  await expect(page.getByText(`${fx.staffName} 2`)).toBeVisible();

  // Voltar ao dia carregando no dia
  await page.getByText(`${fx.staffName} 2`).click();
  await expect(page).toHaveURL(new RegExp(`vista=dia.*data=${fx.day}`));

  // Menu de colaboradores: esconder e voltar a mostrar
  await expect(page.getByRole("region", { name: fx.staffName })).toBeVisible();
  await page.getByRole("button", { name: /Colaboradores/ }).click();
  await page
    .getByRole("checkbox", { name: new RegExp(fx.staffName) })
    .uncheck();
  await expect(page.getByRole("region", { name: fx.staffName })).toHaveCount(0);
  await page.getByRole("button", { name: "Mostrar todos" }).click();
  await expect(page.getByRole("region", { name: fx.staffName })).toBeVisible();
});

test("profissional: só vê a sua própria agenda", async ({ page }) => {
  user = await signInAsNewStaff(page, "clinician");
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await expect(page.getByTestId("agenda-title")).toBeVisible();
  await expect(page.getByRole("region", { name: fx.staffName })).toHaveCount(0);
  await expect(page.getByText(fx.clientName)).toHaveCount(0);
});

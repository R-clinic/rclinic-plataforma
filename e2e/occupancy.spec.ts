import { expect, test } from "@playwright/test";
import { createAgendaFixture, type AgendaFixture } from "./helpers/agenda";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes da ocupação precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

// Relatório de ocupação: por profissional, escolher um, grelha e exportar.
let fx: AgendaFixture | undefined;
let user: TestUser | undefined;
test.afterEach(async () => {
  await fx?.cleanup();
  if (user) await deleteTestUser(user);
  fx = user = undefined;
});

test("administrador vê a ocupação da semana e de um profissional", async ({
  page,
}) => {
  fx = await createAgendaFixture();
  // Horário 09–13 todos os dias; a marcação das 10:00–10:45 ocupa 2 meias horas
  // (1 h); a das 14:00 fica fora do horário e não conta.
  await fx.setHours("09:00", "13:00");
  user = await signInAsNewStaff(page, "admin");

  await page.goto("/relatorios");
  await page.getByRole("link", { name: "Ocupação", exact: true }).click();
  await expect(page).toHaveURL(/\/relatorios\/ocupacao/);
  await page.getByRole("link", { name: "Semana", exact: true }).click();
  await expect(page).toHaveURL(/periodo=semana/);
  await expect(page.getByTestId("occupancy-staff")).toContainText(fx.staffName);

  // Só este profissional.
  await page
    .getByTestId("occupancy-staff")
    .getByRole("link", { name: fx.staffName })
    .click();
  await expect(page).toHaveURL(new RegExp(`profissional=${fx.staffId}`));
  const summary = page.getByTestId("occupancy-summary");
  await expect(summary).toContainText(`Ocupação de ${fx.staffName}`);
  await expect(summary).toContainText(/1 h de \d+ h do horário/);
  await expect(page.getByTestId("occupancy-grid")).toContainText("10h");
  await expect(page.getByTestId("occupancy-free")).toContainText("livres");
  await expect(page.getByTestId("occupancy-staff")).toHaveCount(0);

  // Voltar a todos e exportar.
  await page
    .getByRole("link", { name: "← Ver todos os profissionais" })
    .click();
  await expect(page.getByTestId("occupancy-staff")).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Exportar (Excel)" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^rclinic-ocupacao-.*\.csv$/);
});

test("a receção não vê a ocupação", async ({ page }) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto("/relatorios/ocupacao");
  await expect(
    page.getByText("Os relatórios são só para o administrador."),
  ).toBeVisible();
});

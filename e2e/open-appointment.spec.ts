import { expect, test } from "@playwright/test";
import { createAgendaFixture, type AgendaFixture } from "./helpers/agenda";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

/**
 * «Abrir marcação» na ficha do cliente e na ficha clínica (pedido do Rodrigo,
 * 22/12): leva logo à janela da marcação, na agenda, no dia dela.
 */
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

test("ficha do cliente: «Abrir marcação» abre a janela da marcação", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/clientes/${fx.clientId}`);
  const open = page.getByTestId("client-open-appointment");
  await expect(open).toHaveText(/^Abrir marcação · /);
  await open.click();
  const dialog = page.getByRole("dialog", { name: fx.clientName });
  await expect(dialog).toBeVisible();
  // O endereço deixa de pedir a marcação: fechar não a volta a abrir.
  await expect(page).not.toHaveURL(/marcacao=/);
  await expect(page).toHaveURL(new RegExp(`data=${fx.day}`));
  await dialog.getByRole("button", { name: "Fechar" }).click();
  await expect(dialog).toBeHidden();
});

test("ficha do cliente: cada marcação da lista abre a sua janela", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/clientes/${fx.clientId}?separador=marcacoes`);
  const rows = page.getByTestId("client-appt-link");
  await expect(rows.first()).toBeVisible();
  await rows.first().click();
  await expect(page.getByRole("dialog", { name: fx.clientName })).toBeVisible();
});

test("ficha clínica: botão para a marcação (a de onde se veio ou a atual)", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "admin");
  await page.goto(`/clientes/${fx.clientId}/clinica`);
  await expect(page.getByTestId("clinical-open-appointment")).toHaveText(
    /^Abrir marcação · /,
  );

  const id = fx.appointmentIds[0];
  await page.goto(`/clientes/${fx.clientId}/clinica?marcacao=${id}`);
  const back = page.getByTestId("clinical-open-appointment");
  await expect(back).toHaveText("Voltar à marcação");
  await back.click();
  const dialog = page.getByRole("dialog", { name: fx.clientName });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("10:00");
});

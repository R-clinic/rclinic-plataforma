import { expect, test, type Page } from "@playwright/test";
import {
  createAgendaFixture,
  slotAction,
  type AgendaFixture,
} from "./helpers/agenda";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

/** Bloquear tempo na agenda (reunião, tempo pessoal…) a partir de um espaço vazio. */
if (process.env.CI && !hasSupabase) {
  throw new Error("Testes da agenda precisam do Supabase local.");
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

function column(page: Page) {
  return page.getByRole("region", { name: fx.staffName });
}

/** No telemóvel a coluna das horas fica por cima: centra a coluna do profissional. */
async function centerColumn(page: Page) {
  await column(page).evaluate((el) =>
    el.scrollIntoView({ block: "nearest", inline: "center" }),
  );
}

test("receção: bloqueia tempo, marca por cima depois de confirmar e apaga o bloqueio", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=dia&data=${fx.day}&intervalo=30`);
  const grid = column(page).getByTestId("grid-column");
  await page.locator("[data-ready=true]").first().waitFor();
  const px = Number(await grid.getAttribute("data-slot-px"));

  // 08:00 (07:00 é o topo; 30 min = px).
  await grid.click({ position: { x: 20, y: 2 * px + 5 } });
  await slotAction(page, "Bloquear tempo");
  const dialog = page.getByRole("dialog", { name: "Bloquear tempo" });
  await expect(dialog.getByLabel("Das", { exact: true })).toHaveValue("08:00");
  await expect(dialog.getByLabel("Às", { exact: true })).toHaveValue("09:00");
  await expect(
    dialog.getByRole("combobox", { name: "Profissional" }),
  ).toHaveValue(fx.staffId);
  await dialog.getByRole("radio", { name: "Reunião" }).check();
  await dialog
    .getByRole("textbox", { name: /^Nota/ })
    .fill("Reunião com o hospital");
  await dialog.getByRole("button", { name: "Bloquear", exact: true }).click();
  await expect(dialog).toBeHidden();

  const block = column(page).getByTestId("time-block");
  await expect(block).toContainText("Reunião");
  await expect(block).toContainText("08:00–09:00");
  // A nota só a vê o próprio profissional e o administrador.
  await expect(block).not.toContainText("hospital");

  // Marcar por cima: avisa e só marca depois de confirmar.
  await centerColumn(page);
  await block.click();
  const menu = page.getByTestId("slot-menu");
  await expect(menu).toContainText("Bloqueado: Reunião");
  await slotAction(page, "Nova marcação por cima");
  const booking = page.getByRole("dialog", { name: "Nova marcação" });
  await booking
    .getByRole("textbox", { name: "Procurar cliente" })
    .fill(fx.clientName);
  await booking
    .getByRole("button", { name: new RegExp(fx.clientName) })
    .click();
  await booking
    .getByRole("combobox", { name: "Serviço" })
    .selectOption(fx.serviceId);
  await expect(
    booking.getByRole("combobox", { name: "Profissional" }),
  ).toHaveValue(fx.staffId);
  await booking.getByRole("button", { name: "Marcar", exact: true }).click();
  await expect(booking.getByTestId("booking-error")).toContainText("bloqueado");
  await booking.getByRole("button", { name: "Marcar na mesma" }).click();
  await expect(booking).toBeHidden();
  await expect(
    column(page).getByRole("button", {
      name: new RegExp(`08:\\d\\d.*${fx.clientName}`),
    }),
  ).toBeVisible();

  // Apagar o bloqueio: a marcação por cima deixa uma faixa à direita.
  await centerColumn(page);
  const box = (await block.boundingBox())!;
  await block.click({ position: { x: box.width - 8, y: 8 } });
  await slotAction(page, "Mudar ou apagar bloqueio");
  const edit = page.getByRole("dialog", { name: "Tempo bloqueado" });
  await edit.getByRole("button", { name: "Apagar…" }).click();
  await edit.getByRole("button", { name: "Sim, apagar" }).click();
  await expect(edit).toBeHidden();
  await expect(column(page).getByTestId("time-block")).toHaveCount(0);
});

test("receção: bloquear o almoço todas as semanas", async ({ page }) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=dia&data=${fx.day}&intervalo=30`);
  const grid = column(page).getByTestId("grid-column");
  await page.locator("[data-ready=true]").first().waitFor();
  const px = Number(await grid.getAttribute("data-slot-px"));
  // 13:00.
  await grid.click({ position: { x: 20, y: 12 * px + 5 } });
  await slotAction(page, "Bloquear tempo");
  const dialog = page.getByRole("dialog", { name: "Bloquear tempo" });
  await dialog.getByRole("radio", { name: "Almoço" }).check();
  await dialog.getByRole("checkbox", { name: "Repetir" }).check();
  await expect(dialog).toContainText("5 dias");
  await dialog.getByRole("button", { name: "Bloquear 5 dias" }).click();
  await expect(dialog).toBeHidden();
  await expect(column(page).getByTestId("time-block")).toContainText("Almoço");

  // Apagar este e os seguintes.
  await centerColumn(page);
  await column(page)
    .getByTestId("time-block")
    .click({ position: { x: 5, y: 5 } });
  await slotAction(page, "Mudar ou apagar bloqueio");
  const edit = page.getByRole("dialog", { name: "Tempo bloqueado" });
  await edit.getByRole("button", { name: "Apagar…" }).click();
  await edit
    .getByRole("button", { name: "Apagar este e os seguintes" })
    .click();
  await expect(edit).toBeHidden();
  await expect(column(page).getByTestId("time-block")).toHaveCount(0);
});

test("administrador: tempo pessoal na vista da semana aparece na agenda", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "admin");
  await page.goto(`/agenda?vista=semana&data=${fx.day}&intervalo=30`);
  await page.locator("[data-ready=true]").first().waitFor();
  // Na semana, as colunas são os dias (segunda = 0).
  const idx = (new Date(`${fx.day}T12:00:00Z`).getUTCDay() + 6) % 7;
  const day = page.getByTestId("grid-column").nth(idx);
  const px = Number(await day.getAttribute("data-slot-px"));
  // 20:00 (07:00 é o topo): ao fim do dia não há marcações dos outros testes.
  await day.scrollIntoViewIfNeeded();
  await day.click({ position: { x: 4, y: 26 * px + 5 } });
  await slotAction(page, "Bloquear tempo");
  const dialog = page.getByRole("dialog", { name: "Bloquear tempo" });
  await dialog
    .getByRole("combobox", { name: "Profissional" })
    .selectOption(fx.staffId);
  await dialog.getByRole("radio", { name: "Tempo pessoal" }).check();
  await dialog.getByRole("button", { name: "Bloquear", exact: true }).click();
  await expect(dialog).toBeHidden();
  // Com várias pessoas à vista, o bloco leva o nome de quem é.
  await expect(
    day
      .getByTestId("time-block")
      .filter({ hasText: `Tempo pessoal · ${fx.staffName}` }),
  ).toContainText("20:00–21:00");
});

import { expect, test } from "@playwright/test";
import { createAgendaFixture, type AgendaFixture } from "./helpers/agenda";
import { mainNav } from "./helpers/nav";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes do ecrã «Hoje» precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

// Ecrã «Hoje» da receção: quem vem, dívida, faltas e aniversários.
let fx: AgendaFixture | undefined;
let user: TestUser | undefined;

test.afterEach(async () => {
  if (fx) await fx.cleanup();
  if (user) await deleteTestUser(user);
  fx = user = undefined;
});

const lisbonToday = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(
    new Date(),
  );

test("mostra quem vem, a dívida e quem faz anos", async ({ page }) => {
  fx = await createAgendaFixture();
  const sb = admin();
  // A das 10:00 já chegou e ficou por pagar (35 €) → dívida.
  const { error } = await sb
    .from("appointments")
    .update({ status: "arrived", price_cents: 3500 })
    .eq("id", fx.appointmentIds[0]);
  if (error) throw error;
  // Faz anos no dia do teste (há 40 anos).
  const birth = `${Number(fx.day.slice(0, 4)) - 40}${fx.day.slice(4)}`;
  await sb.from("clients").update({ birth_date: birth }).eq("id", fx.clientId);

  user = await signInAsNewStaff(page, "admin");
  await page.goto("/agenda");
  await (await mainNav(page)).getByRole("link", { name: "Hoje" }).click();
  await expect(page).toHaveURL(/\/hoje$/);
  if (fx.day !== lisbonToday())
    await page.getByRole("link", { name: "Amanhã", exact: true }).click();

  const rows = page.getByTestId("today-row").filter({ hasText: fx.clientName });
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("10:00");
  await expect(rows.first()).toContainText("Chegou");
  await expect(rows.first().getByTestId("today-flag-debt")).toContainText(
    "Deve 35,00 €",
  );
  await expect(rows.nth(1)).toContainText("Por confirmar");
  await expect(page.getByTestId("today-summary")).toContainText("Com dívida");

  const bdays = page.getByTestId("today-birthdays");
  await expect(bdays).toContainText(fx.clientName);
  await expect(bdays).toContainText("Faz 40 anos");
  await bdays.getByRole("link", { name: fx.clientName }).click();
  await expect(page).toHaveURL(new RegExp(`/clientes/${fx.clientId}`));
});

test("sem permissão de pagamentos não mostra dívidas", async ({ page }) => {
  fx = await createAgendaFixture();
  await admin()
    .from("appointments")
    .update({ status: "arrived", price_cents: 3500 })
    .eq("id", fx.appointmentIds[0]);
  user = await signInAsNewStaff(page, "reception_basic");
  await page.goto(fx.day === lisbonToday() ? "/hoje" : "/hoje?dia=amanha");
  const row = page
    .getByTestId("today-row")
    .filter({ hasText: fx.clientName })
    .first();
  await expect(row).toContainText("Chegou");
  await expect(row.getByTestId("today-flag-debt")).toHaveCount(0);
  await expect(page.getByTestId("today-summary")).not.toContainText(
    "Com dívida",
  );
});

test("botões em cada pessoa: chegou, caixa e abrir", async ({ page }) => {
  fx = await createAgendaFixture();
  test.skip(fx.day !== lisbonToday(), "«Chegou» só no próprio dia");
  user = await signInAsNewStaff(page, "reception");
  await page.goto("/hoje");
  const row = page
    .getByTestId("today-row")
    .filter({ hasText: fx.clientName })
    .first();
  await expect(row.getByTestId("today-open")).toHaveAttribute(
    "href",
    `/agenda?marcacao=${fx.appointmentIds[0]}`,
  );
  await row.getByTestId("today-sale").click();
  await expect(
    page
      .getByRole("dialog", { name: /^Caixa/ })
      .getByRole("heading", { name: fx.clientName }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await row.getByTestId("today-arrived").click();
  await expect(row.getByTestId("today-arrived")).toHaveCount(0);
  await expect(row).toContainText("Chegou");
});

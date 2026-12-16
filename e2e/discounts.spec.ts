import { expect, test, type Page } from "@playwright/test";
import {
  createAgendaFixture,
  openAppointment,
  type AgendaFixture,
} from "./helpers/agenda";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes dos descontos precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

let fx: AgendaFixture;
let user: TestUser | undefined;
let discountName = "";

test.beforeEach(async () => {
  fx = await createAgendaFixture();
  discountName = `Estudante ${fx.suffix}`;
  // Serviço a 40 € e marcável online (para o simulador).
  await admin()
    .from("services")
    .update({ price_cents: 4000, online_booking: "everyone" })
    .eq("id", fx.serviceId);
});
test.afterEach(async () => {
  await fx.cleanup();
  await admin().from("discounts").delete().eq("name", discountName);
  if (user) await deleteTestUser(user);
  user = undefined;
});

async function createDiscount(page: Page) {
  await page.goto("/definicoes/descontos");
  await page.getByRole("button", { name: "Novo desconto" }).click();
  await page
    .getByRole("textbox", { name: "Nome do desconto" })
    .fill(discountName);
  await page.getByRole("textbox", { name: "Percentagem (%)" }).fill("10");
  await page.getByRole("button", { name: "Criar desconto" }).click();
  await expect(page.getByTestId("discount-result")).toHaveText(
    "Desconto criado.",
  );
  await expect(page.getByRole("list", { name: "Descontos" })).toContainText(
    `${discountName} · 10 %`,
  );
}

test("desconto habitual do cliente aparece ao marcar e muda-se na marcação", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "admin");
  await createDiscount(page);

  // Ficha do cliente: desconto habitual.
  await page.goto(`/clientes?q=${encodeURIComponent(fx.clientName)}`);
  await page.getByRole("link", { name: new RegExp(fx.clientName) }).click();
  await page.getByRole("link", { name: "Editar" }).click();
  await page
    .getByRole("combobox", { name: "Desconto habitual" })
    .selectOption({ label: discountName });
  await page.getByRole("button", { name: "Guardar alterações" }).click();
  await expect(
    page.getByRole("region", { name: "Dados da ficha" }),
  ).toContainText(discountName);

  // Marcar: o desconto vem escolhido e o preço desce para 36 €.
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await page.getByRole("button", { name: "Nova marcação" }).click();
  const dialog = page.getByRole("dialog", { name: "Nova marcação" });
  await dialog
    .getByRole("textbox", { name: "Procurar cliente" })
    .fill(fx.clientName);
  await dialog.getByRole("button", { name: new RegExp(fx.clientName) }).click();
  await dialog
    .getByRole("combobox", { name: "Serviço" })
    .selectOption(fx.serviceId);
  await dialog
    .getByRole("combobox", { name: "Profissional" })
    .selectOption(fx.staffId);
  await dialog.getByLabel("Dia").fill(fx.day);
  await dialog.getByLabel("Hora de início").fill("12:00");
  await expect(dialog.getByTestId("price-with-discount")).toContainText(
    "36,00",
  );
  await dialog.getByRole("button", { name: "Marcar", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();

  // Na marcação: 36 € com desconto; tirar o desconto volta aos 40 €.
  await page
    .getByRole("region", { name: fx.staffName })
    .getByRole("button", { name: new RegExp(`12:00.*${fx.clientName}`) })
    .click();
  await openAppointment(page);
  const appt = page.getByRole("dialog");
  await expect(appt.getByTestId("appt-price")).toContainText("36,00");
  await appt
    .getByRole("combobox", { name: "Desconto" })
    .selectOption({ label: "Sem desconto" });
  await expect(appt.getByTestId("appt-price")).toContainText("40,00");
});

test("simulador: mostra o portal como o cliente o vê, sem marcar nada", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "admin");
  const sb = admin();
  const { count: before } = await sb
    .from("appointments")
    .select("id", { count: "exact", head: true })
    .eq("staff_id", fx.staffId);

  await page.goto("/definicoes");
  await page
    .getByRole("link", { name: /Simulador da área de cliente/ })
    .click();
  await expect(page.getByText("nada fica marcado")).toBeVisible();
  await expect(page.getByTestId("portal-state")).toBeVisible();
  await page
    .getByRole("radio", { name: new RegExp(`Serviço ${fx.suffix}`) })
    .click();
  // Amanhã (o 2.º dia): escolher a primeira hora livre.
  await page
    .getByRole("radiogroup", { name: "Dia" })
    .getByRole("radio")
    .nth(1)
    .click();
  const hours = page.getByRole("radiogroup", { name: "Hora" });
  await expect(hours.getByRole("radio").first()).toBeVisible();
  await hours.getByRole("radio").first().click();
  await page.getByRole("button", { name: "Confirmar marcação" }).click();
  await expect(page.getByRole("status")).toContainText("Nada foi marcado.");

  const { count: after } = await sb
    .from("appointments")
    .select("id", { count: "exact", head: true })
    .eq("staff_id", fx.staffId);
  expect(after).toBe(before);
});

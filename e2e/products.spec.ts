import { expect, test } from "@playwright/test";
import {
  createAgendaFixture,
  openAppointment,
  type AgendaFixture,
} from "./helpers/agenda";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes dos produtos precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

// Produtos com stock: criar, dar entrada, vender na Caixa (sem stock vende com aviso) e
// ver «Conferir stock». Produtos e pagamentos não se apagam: ficam desativados.
let fx: AgendaFixture;
let user: TestUser | undefined;
let productName = "";

test.beforeEach(async () => {
  fx = await createAgendaFixture();
  // A Caixa da marcação só aparece com valor por pagar.
  await admin()
    .from("appointments")
    .update({ price_cents: 4000 })
    .in("id", fx.appointmentIds);
  productName = `Creme ${Math.random().toString(36).slice(2, 8)}`;
});
test.afterEach(async () => {
  const sb = admin();
  await sb
    .from("products")
    .update({ is_active: false })
    .eq("name", productName);
  if (user) {
    if (user.staffId)
      await sb
        .from("staff_members")
        .update({ is_active: false })
        .eq("id", user.staffId);
    await sb.auth.admin.deleteUser(user.userId);
  }
  user = undefined;
});

test("produto novo, entrada, venda na Caixa sem stock suficiente e «Conferir stock»", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "manager");
  await page.goto("/definicoes/produtos");
  await expect(
    page.getByRole("heading", { name: "Produtos e stock" }),
  ).toBeVisible();

  // Sem IVA escolhido não guarda (nada é assumido).
  await page
    .getByRole("textbox", { name: "Novo produto: nome" })
    .fill(productName);
  await page
    .getByRole("textbox", { name: "Novo produto: preço" })
    .fill("12,50");
  await page.getByRole("button", { name: "Acrescentar produto" }).click();
  await expect(page.getByTestId("product-result")).toContainText(
    "Escolhe o IVA",
  );
  await page
    .getByRole("combobox", { name: "Novo produto: IVA" })
    .selectOption("23");
  await page.getByRole("button", { name: "Acrescentar produto" }).click();
  await expect(page.getByTestId("product-result")).toHaveText(
    `${productName} guardado.`,
  );

  const row = page.getByRole("listitem", { name: productName });
  await expect(row.getByTestId("product-stock")).toHaveText("0");
  await row
    .getByRole("textbox", { name: `${productName}: unidades` })
    .fill("2");
  await row.getByRole("button", { name: "Registar" }).click();
  await expect(row.getByTestId("stock-result")).toHaveText(
    "Entrada de 2 registada.",
  );
  await expect(row.getByTestId("product-stock")).toHaveText("2");
  await expect(row.getByTestId("product-state")).toHaveText("Em stock");

  // Venda na Caixa da marcação: 3 unidades quando só há 2.
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await page
    .getByRole("region", { name: fx.staffName })
    .getByRole("button", { name: new RegExp(`10:00.*${fx.clientName}`) })
    .click();
  await openAppointment(page);
  const appt = page.getByRole("dialog", { name: fx.clientName, exact: true });
  await appt
    .getByRole("region", { name: "Pagamento" })
    .getByRole("button", { name: "Caixa — pagar e faturar" })
    .click();
  const sale = page.getByRole("dialog", { name: /^Caixa/ });
  const picker = sale.getByRole("combobox", { name: "Juntar produto" });
  const option = picker.locator("option", { hasText: productName });
  await expect(option).toContainText("(2 em stock)");
  await picker.selectOption((await option.getAttribute("value")) ?? "");
  await sale
    .getByRole("textbox", { name: `Quantidade de ${productName}` })
    .fill("3");
  await expect(
    sale.getByRole("textbox", { name: `Valor de ${productName}` }),
  ).toHaveValue("37,50");
  await expect(sale.getByTestId("sale-stock-warning")).toHaveText(
    "Só há 2 em stock: a venda faz-se na mesma (conferir o stock).",
  );
  await sale.getByRole("radio", { name: "Dinheiro" }).check();
  await sale.getByRole("button", { name: "Registar pagamento" }).click();
  await expect(sale.getByTestId("sale-result")).toContainText(
    "Pagamento registado",
  );

  await page.goto("/definicoes/produtos");
  const after = page.getByRole("listitem", { name: productName });
  await expect(after.getByTestId("product-stock")).toHaveText("-1");
  await expect(after.getByTestId("product-state")).toHaveText("Conferir stock");
  await expect(page.getByTestId("stock-summary")).toContainText("conferir");

  // Acerto com motivo depois de contar.
  await after
    .getByRole("combobox", { name: `${productName}: movimento` })
    .selectOption("adjust");
  await after
    .getByRole("textbox", { name: `${productName}: unidades` })
    .fill("1");
  await after
    .getByRole("textbox", { name: `${productName}: motivo` })
    .fill("Contagem");
  await after.getByRole("button", { name: "Registar" }).click();
  await expect(after.getByTestId("product-stock")).toHaveText("0");
});

test("a receção vende mas não abre os produtos (sem a permissão)", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto("/definicoes/produtos");
  await expect(page.getByText(/Não tens (permissão|acesso)/)).toBeVisible();
});

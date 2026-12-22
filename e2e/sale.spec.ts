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
  throw new Error("Testes da caixa precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

// Venda rápida a partir da agenda (como a "Caixa" do Zappy). A faturação no Moloni está
// desligada nestes testes (só o projeto "global" a liga): o pagamento fica por faturar.
let fx: AgendaFixture;
let user: TestUser | undefined;

test.beforeEach(async () => {
  fx = await createAgendaFixture();
  await admin()
    .from("services")
    .update({ price_cents: 4000 })
    .eq("id", fx.serviceId);
  await admin()
    .from("appointments")
    .update({ price_cents: 4000 })
    .in("id", fx.appointmentIds);
});
// Pagamentos não se apagam: o utilizador de teste fica desativado (como em billing.spec).
test.afterEach(async () => {
  if (user) {
    const sb = admin();
    if (user.staffId)
      await sb
        .from("staff_members")
        .update({ is_active: false })
        .eq("id", user.staffId);
    await sb.auth.admin.deleteUser(user.userId);
  }
  user = undefined;
});

test("Caixa na marcação: paga a consulta e junta outra coisa na mesma venda", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await page
    .getByRole("region", { name: fx.staffName })
    .getByRole("button", { name: new RegExp(`10:00.*${fx.clientName}`) })
    .click();
  await openAppointment(page);
  const appt = page.getByRole("dialog", { name: fx.clientName, exact: true });
  const pay = appt.getByRole("region", { name: "Pagamento" });
  await expect(pay.getByTestId("appt-payment-status")).toHaveText(
    "Por pagar: 40,00 €.",
  );
  await pay.getByRole("button", { name: "Caixa — pagar e faturar" }).click();

  const sale = page.getByRole("dialog", { name: /^Caixa/ });
  await expect(sale.getByTestId("sale-line")).toHaveCount(1);
  await expect(sale.getByTestId("sale-total")).toHaveText("40,00 €");

  await sale.getByRole("button", { name: "+ Outro" }).click();
  await sale
    .getByRole("textbox", { name: "Descrição" })
    .fill("Bola de pilates");
  await sale
    .getByRole("textbox", { name: "Valor de Bola de pilates" })
    .fill("12");
  await expect(sale.getByTestId("sale-total")).toHaveText("52,00 €");

  // Sem o Moloni ligado não se emite daqui: fica só o registo do pagamento.
  await expect(
    sale.getByRole("radio", { name: "Emitir fatura-recibo agora" }),
  ).toBeDisabled();
  await expect(
    sale.getByRole("radio", {
      name: "Só registar o pagamento (faturar mais tarde)",
    }),
  ).toBeChecked();

  // Sem forma de pagamento não regista.
  await expect(
    sale.getByRole("button", { name: "Registar pagamento" }),
  ).toBeDisabled();
  await sale.getByRole("radio", { name: "MB WAY" }).check();
  await sale.getByRole("button", { name: "Registar pagamento" }).click();
  await expect(sale.getByTestId("sale-result")).toContainText(
    "Pagamento registado: 52,00 € (2 linhas).",
  );
  await expect(sale.getByTestId("sale-result")).toContainText("Por faturar");
  await sale.getByRole("button", { name: "Feito" }).click();

  // A janela da marcação mostra a consulta paga.
  await expect(pay.getByTestId("appt-payment-status")).toHaveText(
    "Paga (40,00 €).",
  );
});

test("Caixa no menu rápido da marcação: abre a venda com a consulta já lá", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await page
    .getByRole("region", { name: fx.staffName })
    .getByRole("button", { name: new RegExp(`10:00.*${fx.clientName}`) })
    .click();
  await page
    .getByRole("menu", { name: `Marcação de ${fx.clientName}` })
    .getByRole("menuitem", { name: "Caixa", exact: true })
    .click();

  const sale = page.getByRole("dialog", { name: /^Caixa/ });
  await expect(sale.getByTestId("sale-line")).toHaveCount(1);
  await expect(sale.getByTestId("sale-total")).toHaveText("40,00 €");
  await sale.getByRole("radio", { name: "Dinheiro" }).check();
  await sale.getByRole("button", { name: "Registar pagamento" }).click();
  await expect(sale.getByTestId("sale-result")).toContainText(
    "Pagamento registado: 40,00 €.",
  );
});

test("sem permissão de pagamentos o menu rápido não mostra «Caixa»", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception_basic");
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await page
    .getByRole("region", { name: fx.staffName })
    .getByRole("button", { name: new RegExp(`10:00.*${fx.clientName}`) })
    .click();
  const menu = page.getByRole("menu", { name: `Marcação de ${fx.clientName}` });
  await expect(
    menu.getByRole("menuitem", { name: "Abrir marcação" }),
  ).toBeVisible();
  await expect(
    menu.getByRole("menuitem", { name: "Caixa", exact: true }),
  ).toHaveCount(0);
});

test("botão da agenda: escolhe o cliente, junta um serviço e regista; dívida só para marcações", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await page.getByTestId("sale-fab").click();
  const sale = page.getByRole("dialog", { name: /^Caixa/ });
  await sale
    .getByRole("textbox", { name: "Procurar cliente" })
    .fill(fx.clientName);
  await sale.getByRole("button", { name: new RegExp(fx.clientName) }).click();

  // As marcações do cliente com valor por pagar aparecem para juntar.
  await expect(
    sale.getByRole("combobox", { name: "Juntar serviço" }),
  ).toBeVisible();
  await sale
    .getByRole("combobox", { name: "Juntar serviço" })
    .selectOption({ label: `Serviço ${fx.suffix} — 40,00 €` });
  await expect(sale.getByTestId("sale-line")).toHaveCount(1);

  await sale.getByRole("radio", { name: "Fica em dívida" }).check();
  await sale.getByRole("button", { name: "Deixar em dívida" }).click();
  await expect(sale.getByRole("alert")).toHaveText(
    "Só marcações e packs podem ficar em dívida.",
  );

  await sale.getByRole("radio", { name: "Dinheiro" }).check();
  await sale
    .getByRole("textbox", { name: `Valor de Serviço ${fx.suffix}` })
    .fill("35");
  await sale.getByRole("button", { name: "Registar pagamento" }).click();
  await expect(sale.getByTestId("sale-result")).toContainText(
    "Pagamento registado: 35,00 €.",
  );
});

test("Caixa: «Nova venda» na própria página abre a venda", async ({ page }) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto("/caixa");
  await page.getByTestId("cash-new-sale").click();
  const sale = page.getByRole("dialog", { name: /^Caixa/ });
  await expect(sale).toBeVisible();
  await expect(
    sale.getByRole("textbox", { name: /cliente/i }).first(),
  ).toBeVisible();
});

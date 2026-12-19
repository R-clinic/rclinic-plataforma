import { expect, test } from "@playwright/test";
import {
  createAgendaFixture,
  openAppointment,
  type AgendaFixture,
} from "./helpers/agenda";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { hasSupabase, type TestUser } from "./helpers/supabase";
import { mainNav } from "./helpers/nav";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes da caixa precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

// Pagamentos e faturas nunca se apagam (só se anulam): os dados de teste ficam
// na BD local; as contas de acesso são apagadas.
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

test("pack vendido e pago, sessão descontada na marcação, consulta paga e faturas registadas", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "admin");
  const packName = `Pack ${fx.suffix}`;

  // Definições → Packs: 2 sessões, 70 €, 90 dias, no serviço do teste.
  await page.goto("/definicoes/packs");
  await page.getByRole("button", { name: "Novo pack" }).click();
  const form = page.getByRole("form", { name: "Novo pack" });
  await form.getByRole("textbox", { name: "Nome do pack" }).fill(packName);
  await form.getByRole("textbox", { name: "Sessões" }).fill("2");
  await form.getByRole("textbox", { name: "Preço (€)" }).fill("70,00");
  await form.getByRole("textbox", { name: "Prazo (dias)" }).fill("90");
  await form.getByRole("checkbox", { name: `Serviço ${fx.suffix}` }).check();
  await form.getByRole("button", { name: "Criar pack" }).click();
  await expect(page.getByTestId("pack-result")).toHaveText("Pack criado.");
  await expect(page.getByRole("list", { name: "Packs" })).toContainText(
    "2 sessões · 70,00 € · 3 meses",
  );

  // Ficha do cliente: vender o pack e registar o pagamento.
  await page.goto(`/clientes?q=${encodeURIComponent(fx.clientName)}`);
  await page.getByRole("link", { name: new RegExp(fx.clientName) }).click();
  await page.getByRole("link", { name: "Conta e pagamentos" }).click();
  const account = page.getByRole("region", { name: "Conta do cliente" });
  await account.getByRole("button", { name: "Vender pack" }).click();
  const packSelect = account.getByRole("combobox", { name: "Pack" });
  await packSelect.selectOption(
    (await packSelect
      .locator("option", { hasText: packName })
      .getAttribute("value"))!,
  );
  await account.getByRole("button", { name: "Vender", exact: true }).click();
  await expect(account.getByTestId("account-result")).toContainText(
    "Pack vendido",
  );
  const packs = account.getByRole("list", { name: "Packs do cliente" });
  await expect(packs).toContainText("falta pagar 70,00 €");
  await expect(account.getByTestId("client-debt")).toContainText(
    "Em dívida: 70,00 €",
  );
  const payPack = account.getByRole("form", {
    name: "Registar pagamento do pack",
  });
  await expect(payPack.getByRole("textbox", { name: "Valor (€)" })).toHaveValue(
    "70,00",
  );
  await payPack
    .getByRole("combobox", { name: "Forma de pagamento" })
    .selectOption({ label: "MB WAY" });
  await payPack
    .getByRole("button", { name: "Registar pagamento do pack" })
    .click();
  await expect(account.getByTestId("account-result")).toHaveText(
    "Pagamento registado (por faturar).",
  );
  await expect(packs).toContainText("pago");
  await expect(account.getByTestId("client-debt")).toContainText("Sem dívida");

  // Fatura emitida mais tarde: a consumidor final.
  const payments = account.getByRole("list", {
    name: "Pagamentos do cliente",
  });
  await expect(payments).toContainText("Por faturar");
  await payments.getByRole("button", { name: "Registar fatura" }).click();
  const inv = account.getByRole("form", { name: "Registar fatura" });
  await inv
    .getByRole("textbox", { name: "N.º da fatura-recibo" })
    .fill(`FR T${fx.suffix}/1`);
  await inv.getByRole("radio", { name: "Consumidor final (sem NIF)" }).check();
  await inv.getByRole("button", { name: "Guardar fatura" }).click();
  await expect(account.getByTestId("account-result")).toHaveText(
    "Fatura registada (consumidor final).",
  );
  await expect(payments).toContainText("Faturado a consumidor final");

  // Agenda: a consulta das 10:00 usa uma sessão do pack.
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await page
    .getByRole("region", { name: fx.staffName })
    .getByRole("button", { name: new RegExp(`10:00.*${fx.clientName}`) })
    .click();
  await openAppointment(page);
  let dialog = page.getByRole("dialog");
  const pay = dialog.getByRole("region", { name: "Pagamento" });
  await expect(pay.getByTestId("appt-payment-status")).toHaveText(
    "Por pagar: 40,00 €.",
  );
  await pay
    .getByRole("button", {
      name: new RegExp(`Usar o pack «${packName}» \\(restam 2`),
    })
    .click();
  await expect(pay.getByTestId("appt-payment-status")).toHaveText(
    `Paga com o pack «${packName}» (restam 1).`,
  );
  await dialog.getByRole("button", { name: "Fechar" }).click();

  // A das 14:00 fica concluída e paga em dinheiro.
  await page
    .getByRole("region", { name: fx.staffName })
    .getByRole("button", { name: new RegExp(`14:00.*${fx.clientName}`) })
    .click();
  await openAppointment(page);
  dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Concluída" }).click();
  await expect(dialog.getByTestId("appt-status")).toHaveText("Concluída");
  const pay2 = dialog.getByRole("region", { name: "Pagamento" });
  await pay2.getByRole("button", { name: "Registar pagamento" }).click();
  await expect(pay2.getByTestId("appt-payment-status")).toHaveText(
    "Paga (40,00 €).",
  );
  await dialog.getByRole("button", { name: "Fechar" }).click();

  // Caixa: o pagamento está por faturar; regista-se a fatura com NIF.
  await page.goto("/caixa");
  const rowOf = () =>
    page.getByTestId("cash-row").filter({ hasText: fx.clientName });
  await expect(rowOf()).toContainText("40,00 €");
  await rowOf().getByRole("button", { name: "Registar fatura" }).click();
  const fillInvoice = async (n: string) => {
    const inv2 = page.getByRole("form", { name: "Registar fatura" });
    await inv2.getByRole("textbox", { name: "N.º da fatura-recibo" }).fill(n);
    await inv2.getByRole("radio", { name: "Com NIF" }).check();
    await inv2.getByRole("textbox", { name: "NIF" }).fill("123456789");
    await inv2.getByRole("button", { name: "Guardar fatura" }).click();
  };
  await fillInvoice(`FR T${fx.suffix}/2`);
  const result = page.getByTestId("cash-result");
  await expect(result).toContainText("registada (com NIF)");
  await expect(rowOf()).toHaveCount(0);

  // Enganei-me: "Desfazer" logo a seguir devolve-o a «Por faturar».
  await result.getByRole("button", { name: "Desfazer" }).click();
  await expect(result).toContainText("Fatura desfeita");
  await expect(rowOf()).toContainText("40,00 €");

  // Regista-se outra vez e, mais tarde, corrige-se para consumidor final.
  await rowOf().getByRole("button", { name: "Registar fatura" }).click();
  await fillInvoice(`FR T${fx.suffix}/3`);
  await expect(result).toContainText("registada (com NIF)");
  await page.getByRole("tab", { name: /Todos os pagamentos/ }).click();
  const invoiced = page
    .getByTestId("cash-row")
    .filter({ hasText: `FR T${fx.suffix}/3` });
  await expect(invoiced).toContainText("Faturado com NIF");
  await invoiced.getByRole("button", { name: "Corrigir ▾" }).click();
  await page
    .getByRole("menuitem", { name: /Trocar NIF \/ consumidor final/ })
    .click();
  const fix = page.getByRole("form", { name: "Registar fatura" });
  await fix.getByRole("radio", { name: "Consumidor final (sem NIF)" }).check();
  await fix.getByRole("button", { name: "Guardar correção" }).click();
  await expect(result).toHaveText("Fatura corrigida: consumidor final.");
  await expect(invoiced).toContainText("Faturado a consumidor final");
});

test("a caixa e a conta do cliente não aparecem a quem não regista pagamentos", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "clinician");
  await expect(
    (await mainNav(page)).getByRole("link", { name: "Caixa" }),
  ).toHaveCount(0);
  await page.goto("/caixa");
  await expect(
    page.getByText("Não tens permissão para ver a caixa."),
  ).toBeVisible();
});

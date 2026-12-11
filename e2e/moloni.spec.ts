import { expect, test } from "@playwright/test";
import { createAgendaFixture, type AgendaFixture } from "./helpers/agenda";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes da faturação precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

// A definição «faturação ligada» é da clínica toda: corre no projeto "global" (depois dos
// outros testes, ver playwright.config.ts) e volta a desligar no fim. Sem as chaves do Moloni (local e CI) a app está em modo de teste.
let fx: AgendaFixture;
let user: TestUser | undefined;

test.beforeEach(async () => {
  fx = await createAgendaFixture();
});
test.afterEach(async () => {
  await admin()
    .from("invoicing_settings")
    .update({ moloni_enabled: false, auto_issue: false })
    .eq("id", true);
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

test("ligar a faturação no Moloni e emitir da Caixa (modo de teste)", async ({
  page,
}) => {
  const { error } = await admin()
    .from("manual_payments")
    .insert({
      client_id: fx.clientId,
      kind: "other",
      amount_cents: 3500,
      method: "cash",
      note: `Sessão ${fx.suffix}`,
    });
  expect(error).toBeNull();

  user = await signInAsNewStaff(page, "admin");
  await page.goto("/definicoes/faturacao");
  await expect(page.getByTestId("moloni-status")).toContainText(
    "Modo de teste",
  );
  const form = page.getByRole("form", { name: "Definições da faturação" });
  await form
    .getByRole("checkbox", { name: /Faturar no Moloni a partir da app/ })
    .check();
  await expect(form.getByRole("textbox", { name: /isenção/ })).toHaveValue(
    "M07",
  );
  await form.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByTestId("invoicing-result")).toHaveText(
    "Definições da faturação guardadas.",
  );

  // Caixa → Por faturar → Emitir no Moloni (consumidor final).
  await page.goto("/caixa");
  const row = page
    .getByTestId("cash-row")
    .filter({ hasText: fx.clientName })
    .first();
  await row.getByRole("button", { name: "Emitir no Moloni" }).click();
  const emit = page.getByRole("form", { name: "Emitir no Moloni" });
  await expect(emit).toContainText("Modo de teste");
  await emit.getByRole("radio", { name: "Consumidor final (sem NIF)" }).check();
  await emit.getByRole("button", { name: "Emitir fatura-recibo" }).click();
  await expect(page.getByTestId("cash-result")).toContainText("Modo de teste");
  // Continua por faturar, marcado como teste; pode registar-se à mão.
  await expect(row.getByTestId("invoice-job")).toHaveText(
    "Teste (não emitida)",
  );
  await expect(
    row.getByRole("button", { name: "Registar fatura" }),
  ).toBeVisible();

  // Caixa da agenda (venda rápida) com a faturação ligada: pagar e emitir de uma vez.
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await page.getByTestId("sale-fab").click();
  const sale = page.getByRole("dialog", { name: /^Caixa/ });
  await sale
    .getByRole("textbox", { name: "Procurar cliente" })
    .fill(fx.clientName);
  await sale.getByRole("button", { name: new RegExp(fx.clientName) }).click();
  await sale.getByRole("button", { name: "+ Outro" }).click();
  await sale.getByRole("textbox", { name: "Descrição" }).fill("Sessão extra");
  await sale.getByRole("textbox", { name: "Valor de Sessão extra" }).fill("20");
  await sale.getByRole("radio", { name: "Dinheiro" }).check();
  // Com o Moloni ligado, "emitir agora" vem escolhido.
  await expect(
    sale.getByRole("radio", { name: "Emitir fatura-recibo agora" }),
  ).toBeChecked();
  // O NIF vem da ficha (sem ele, consumidor final); escolhe-se imprimir ou email.
  await expect(sale.getByTestId("sale-invoice-nif")).toBeVisible();
  await sale.getByRole("radio", { name: "Imprimir" }).check();
  await sale
    .getByRole("button", { name: "Pagar e emitir fatura-recibo" })
    .click();
  await expect(sale.getByTestId("sale-result")).toContainText(
    "Pagamento registado: 20,00 €.",
  );
  await expect(sale.getByTestId("sale-result")).toContainText("Modo de teste");
  await sale.getByRole("button", { name: "Feito" }).click();

  // "Só registar o pagamento": fica por faturar, sem pedido de fatura.
  await page.getByTestId("sale-fab").click();
  await sale
    .getByRole("textbox", { name: "Procurar cliente" })
    .fill(fx.clientName);
  await sale.getByRole("button", { name: new RegExp(fx.clientName) }).click();
  await sale.getByRole("button", { name: "+ Outro" }).click();
  await sale.getByRole("textbox", { name: "Descrição" }).fill("Toalha");
  await sale.getByRole("textbox", { name: "Valor de Toalha" }).fill("5");
  await sale.getByRole("radio", { name: "MB WAY" }).check();
  await sale
    .getByRole("radio", {
      name: "Só registar o pagamento (faturar mais tarde)",
    })
    .check();
  await expect(sale.getByRole("radio", { name: "Imprimir" })).toHaveCount(0);
  await sale.getByRole("button", { name: "Registar pagamento" }).click();
  await expect(sale.getByTestId("sale-result")).toContainText(
    "Pagamento registado: 5,00 €.",
  );
  await expect(sale.getByTestId("sale-result")).toContainText("Por faturar");

  // Registo das emissões nas definições.
  await page.goto("/definicoes/faturacao");
  await expect(
    page.getByTestId("invoice-job-row").filter({ hasText: fx.clientName }),
  ).toHaveCount(2);
  await expect(
    page
      .getByTestId("invoice-job-row")
      .filter({ hasText: fx.clientName })
      .first(),
  ).toContainText("Teste (não emitida)");
});

import { expect, test } from "@playwright/test";
import { createAgendaFixture, type AgendaFixture } from "./helpers/agenda";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes da faturação precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

// A definição «faturação ligada» é da clínica toda: corre só num projeto, e volta a
// desligar no fim. Sem as chaves do Moloni (local e CI) a app está em modo de teste.
let fx: AgendaFixture;
let user: TestUser | undefined;

test.beforeEach(async ({}, info) => {
  test.skip(info.project.name !== "desktop", "Definição global: só desktop.");
  fx = await createAgendaFixture();
});
test.afterEach(async ({}, info) => {
  if (info.project.name !== "desktop") return;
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

  // Registo das emissões nas definições.
  await page.goto("/definicoes/faturacao");
  await expect(
    page.getByTestId("invoice-job-row").filter({ hasText: fx.clientName }),
  ).toContainText("Teste (não emitida)");
});

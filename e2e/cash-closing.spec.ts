import { expect, test } from "@playwright/test";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes do fecho de caixa precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

// Fecho de caixa: a receção conta a gaveta, vê a diferença e fecha; uma diferença pede o motivo.
// Os fechos e pagamentos não se apagam: usa-se um dia antigo ao acaso e uma ficha que fica desativada.
let user: TestUser | undefined;
let clientId = "";

test.afterEach(async () => {
  // Os fechos guardam quem fechou: a pessoa de teste fica desativada (como na venda).
  if (user) {
    const sb = admin();
    if (user.staffId)
      await sb
        .from("staff_members")
        .update({ is_active: false })
        .eq("id", user.staffId);
    await sb.auth.admin.deleteUser(user.userId);
  }
  if (clientId)
    await admin()
      .from("clients")
      .update({ is_active: false })
      .eq("id", clientId);
  user = undefined;
  clientId = "";
});

test("a receção conta o dinheiro, fecha a caixa e corrige com motivo", async ({
  page,
}) => {
  const day = new Date(
    Date.UTC(2019, 0, 1) + Math.floor(Math.random() * 360) * 864e5,
  )
    .toISOString()
    .slice(0, 10);
  const { data: c } = await admin()
    .from("clients")
    .insert({ full_name: `Fecho ${Date.now().toString(36)}` })
    .select("id")
    .single();
  clientId = c!.id;
  await admin()
    .from("manual_payments")
    .insert([
      {
        client_id: clientId,
        kind: "other",
        amount_cents: 2500,
        method: "cash",
        paid_on: day,
        note: "teste",
      },
      {
        client_id: clientId,
        kind: "other",
        amount_cents: 4000,
        method: "mbway",
        paid_on: day,
        note: "teste",
      },
    ]);
  user = await signInAsNewStaff(page, "reception");

  await page.goto(`/caixa/fecho?data=${day}`);
  await expect(
    page.getByRole("heading", { name: "Fecho de caixa" }),
  ).toBeVisible();
  await expect(page.getByTestId("closing-totals")).toContainText("MB WAY");

  const form = page.getByTestId("cash-close-form");
  await form.getByLabel("Fundo de caixa no início do dia").fill("50,00");
  await expect(page.getByTestId("cash-expected")).toHaveText(/75,00/);
  // Contar por notas: 50 + 20 + 5 = 75 € → certo.
  await form.locator("summary").click();
  await form.getByLabel("Quantidade de 50 €").fill("1");
  await form.getByLabel("Quantidade de 20 €").fill("1");
  await form.getByLabel("Quantidade de 5 €").fill("1");
  await expect(page.getByTestId("cash-counted")).toHaveValue("75,00");
  await expect(page.getByTestId("cash-difference")).toHaveText("Certo");
  await page.getByTestId("cash-close-submit").click();
  await expect(page.getByTestId("closing-done")).toContainText("Certo");

  // Corrigir: faltam 5 € → pede o motivo.
  await page.getByTestId("cash-counted").fill("70");
  await expect(page.getByTestId("cash-difference")).toHaveText(/Faltam 5,00/);
  await page.getByTestId("cash-reason").fill("Troco mal dado");
  await page.getByTestId("cash-close-submit").click();
  await expect(page.getByTestId("closing-done")).toContainText("Faltam 5,00");
  await expect(page.getByTestId("closing-done")).toContainText(
    "Troco mal dado",
  );
  await expect(page.getByTestId("closing-recent")).toContainText("Faltam 5,00");
});

import { expect, test } from "@playwright/test";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes da Caixa precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

// Venda a meio: guardar para depois, encontrar em «Vendas a meio» e acabá-la.
// Pagamentos não se apagam: a pessoa e a ficha de teste ficam desativadas.
let user: TestUser | undefined;
let clientId = "";

test.afterEach(async () => {
  const sb = admin();
  if (user) {
    if (user.staffId)
      await sb
        .from("staff_members")
        .update({ is_active: false })
        .eq("id", user.staffId);
    await sb.auth.admin.deleteUser(user.userId);
  }
  if (clientId)
    await sb.from("clients").update({ is_active: false }).eq("id", clientId);
  user = undefined;
  clientId = "";
});

test("a receção guarda uma venda a meio e acaba-a mais tarde", async ({
  page,
}, info) => {
  const name = `Rascunho ${info.project.name} ${Math.random().toString(36).slice(2, 8)}`;
  const { data: c } = await admin()
    .from("clients")
    .insert({ full_name: name })
    .select("id")
    .single();
  clientId = c!.id;
  user = await signInAsNewStaff(page, "reception");

  await page.goto("/caixa");
  await page.getByTestId("cash-new-sale").click();
  let sale = page.getByRole("dialog", { name: /^Caixa/ });
  await sale.getByRole("textbox", { name: "Procurar cliente" }).fill(name);
  await sale.getByRole("button", { name: new RegExp(name) }).click();
  await sale.getByRole("button", { name: "+ Outro" }).click();
  await sale
    .getByRole("textbox", { name: "Descrição" })
    .fill("Bola de pilates");
  await sale
    .getByRole("textbox", { name: "Valor de Bola de pilates" })
    .fill("12,50");
  await sale.getByTestId("sale-save-draft").click();
  await expect(sale.getByTestId("sale-result")).toContainText("guardada");
  await sale.getByRole("button", { name: "Feito" }).click();

  // Aparece na Caixa e continua-se com as mesmas linhas.
  const row = page.getByTestId("sale-draft-row").filter({ hasText: name });
  await expect(row).toContainText("12,50");
  await row.getByRole("button", { name: "Continuar" }).click();
  sale = page.getByRole("dialog", { name: new RegExp(name) });
  await expect(sale.getByTestId("sale-draft-resumed")).toBeVisible();
  await expect(sale.getByRole("textbox", { name: "Descrição" })).toHaveValue(
    "Bola de pilates",
  );
  await expect(sale.getByTestId("sale-total")).toHaveText(/12,50/);
  await sale.getByRole("radio", { name: "Dinheiro" }).check();
  const onlyRegister = sale.getByRole("radio", {
    name: "Só registar o pagamento (faturar mais tarde)",
  });
  if (await onlyRegister.isEnabled()) await onlyRegister.check();
  await sale.getByRole("button", { name: "Registar pagamento" }).click();
  await expect(sale.getByTestId("sale-result")).toContainText(
    "Pagamento registado",
  );
  await sale.getByRole("button", { name: "Feito" }).click();
  await expect(
    page.getByTestId("sale-draft-row").filter({ hasText: name }),
  ).toHaveCount(0);
});

import { expect, test } from "@playwright/test";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes do controlo de faltas precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

// Bloqueio das marcações online por faltas (Definições → Portal). Muda a clínica toda:
// corre no projeto `global`, depois dos outros.
let user: TestUser | undefined;
test.afterEach(async () => {
  await admin()
    .from("portal_settings")
    .update({ no_show_block: null, no_show_months: 6 })
    .eq("id", true);
  if (user) await deleteTestUser(user);
  user = undefined;
});

async function block() {
  const { data } = await admin()
    .from("portal_settings")
    .select("no_show_block, no_show_months")
    .single();
  return data;
}

test("faltas: ligar e desligar o bloqueio das marcações online", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "admin");
  await page.goto("/definicoes/portal");
  const field = page.getByTestId("no-show-block");
  await expect(field).toHaveValue("");
  await field.fill("3");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByTestId("portal-result")).toContainText("Guardado");
  expect(await block()).toEqual({ no_show_block: 3, no_show_months: 6 });

  await field.fill("0");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByTestId("portal-result")).toContainText("entre 1 e 20");

  await field.fill("");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByTestId("portal-result")).toContainText("Guardado");
  expect((await block())?.no_show_block).toBeNull();
});

import { expect, test } from "@playwright/test";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

/**
 * Feriados nacionais em Definições → Encerramentos. Muda dias fechados da clínica
 * toda: corre sozinho (projeto "global") e repõe tudo no fim.
 */
if (process.env.CI && !hasSupabase) {
  throw new Error("Testes das definições precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

let user: TestUser | undefined;
test.afterEach(async () => {
  const sb = admin();
  await sb.from("clinic_closures").delete().eq("holiday", true);
  await sb
    .from("closure_settings")
    .update({ auto_national_holidays: false })
    .eq("id", true);
  if (user) await deleteTestUser(user);
});

test("ligar o fecho automático e fechar já os feriados", async ({ page }) => {
  const nextYear = new Date().getFullYear() + 1;
  user = await signInAsNewStaff(page, "admin");
  await page.goto("/definicoes/encerramentos");

  const auto = page.getByRole("checkbox", {
    name: /Fechar sozinho nos feriados nacionais/,
  });
  await expect(auto).not.toBeChecked();
  const result = page.getByTestId("holidays-result");
  await expect(async () => {
    await auto.check();
    await expect(result).toContainText("passam a fechar sozinhos", {
      timeout: 2000,
    });
  }).toPass();

  await page
    .getByRole("button", { name: "Fechar já os feriados nacionais" })
    .click();
  await expect(result).toContainText(/feriados fechados/);
  const list = page.getByRole("list", { name: "Dias fechados" });
  await expect(list).toContainText("Feriado: Natal");
  await expect(list).toContainText(`${nextYear}`);
  await expect(list).toContainText("feriado nacional");

  // Uma 2.ª vez não fecha nada de novo.
  await page
    .getByRole("button", { name: "Fechar já os feriados nacionais" })
    .click();
  await expect(result).toHaveText("Os feriados já estavam todos fechados.");
});

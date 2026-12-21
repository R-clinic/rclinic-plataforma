import { expect, test } from "@playwright/test";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error(
    "Testes das definições do inquérito precisam do Supabase local.",
  );
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

// Definições → Mensagens → Inquérito de satisfação (muda uma definição de toda a clínica:
// corre no projeto `global`).
let user: TestUser | undefined;
test.afterEach(async () => {
  await admin()
    .from("message_settings")
    .update({
      survey_enabled: false,
      survey_after_first: true,
      survey_idle_days: 21,
    })
    .eq("id", true);
  if (user) await deleteTestUser(user);
  user = undefined;
});

test("ligar o inquérito e mudar os dias", async ({ page }) => {
  user = await signInAsNewStaff(page, "admin");
  await page.goto("/definicoes/mensagens");
  const box = page.getByTestId("survey-settings");
  await expect(
    box.getByRole("checkbox", { name: "Enviar inquéritos" }),
  ).not.toBeChecked();
  await expect(
    box.getByRole("checkbox", { name: "No dia a seguir à 1.ª consulta" }),
  ).toBeChecked();
  const days = box.getByRole("textbox");
  await expect(days).toHaveValue("21");

  await box.getByRole("checkbox", { name: "Enviar inquéritos" }).check();
  await days.fill("3");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByTestId("messages-result")).toContainText(
    "entre 7 e 180",
  );

  await days.fill("28");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByTestId("messages-result")).toContainText("Guardado");
  const { data } = await admin()
    .from("message_settings")
    .select("survey_enabled, survey_idle_days")
    .single();
  expect(data).toEqual({ survey_enabled: true, survey_idle_days: 28 });
});

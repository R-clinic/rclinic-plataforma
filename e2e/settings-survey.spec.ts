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
type Q = { id: string; label: string; sort: number; is_active: boolean };
let saved: Q[] | undefined;
test.afterEach(async () => {
  if (saved) {
    const sb = admin();
    const ids = saved.map((q) => q.id);
    await sb
      .from("survey_questions")
      .delete()
      .not("id", "in", `(${ids.join(",")})`);
    for (const q of saved)
      await sb
        .from("survey_questions")
        .update({ label: q.label, sort: q.sort, is_active: q.is_active })
        .eq("id", q.id);
    saved = undefined;
  }
  await admin()
    .from("message_settings")
    .update({
      survey_enabled: false,
      survey_after_first: true,
      survey_idle_days: 21,
      winback_enabled: false,
      winback_months: 6,
      pilates_overdue_enabled: false,
      pilates_overdue_days: 5,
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

test("mudar, juntar e desligar perguntas do inquérito", async ({ page }) => {
  const { data } = await admin()
    .from("survey_questions")
    .select("id, label, sort, is_active");
  saved = (data ?? []) as Q[];
  user = await signInAsNewStaff(page, "admin");
  await page.goto("/definicoes");
  await page.getByRole("link", { name: /Inquérito de satisfação/ }).click();
  await expect(page).toHaveURL(/\/definicoes\/inquerito/);
  const rows = page.getByTestId("survey-question-row");
  await expect(rows).toHaveCount(9);
  await expect(rows.first()).toContainText("principal, fica sempre");

  await rows.nth(5).getByRole("textbox").fill("Receção: simpatia e rapidez");
  await rows.nth(6).getByRole("checkbox", { name: "Ligada" }).uncheck();
  await page.getByRole("button", { name: "+ Juntar pergunta" }).click();
  await rows.nth(9).getByRole("textbox").fill("Recomendou-nos a alguém?");
  await rows.nth(9).getByRole("combobox").selectOption("yesno");
  await page.getByRole("button", { name: "Guardar perguntas" }).click();
  await expect(page.getByTestId("survey-questions-result")).toHaveText(
    "Perguntas guardadas.",
  );

  const { data: after } = await admin()
    .from("survey_questions")
    .select("label, kind, is_active")
    .order("sort");
  expect(after).toEqual(
    expect.arrayContaining([
      { label: "Receção: simpatia e rapidez", kind: "stars", is_active: true },
      { label: "Instalações e limpeza", kind: "stars", is_active: false },
      { label: "Recomendou-nos a alguém?", kind: "yesno", is_active: true },
    ]),
  );
});

test("ligar o convite para voltar e mudar os meses", async ({ page }) => {
  user = await signInAsNewStaff(page, "admin");
  await page.goto("/definicoes/mensagens");
  const box = page.getByTestId("winback-settings");
  const on = box.getByRole("checkbox", { name: "Enviar convites para voltar" });
  await expect(on).not.toBeChecked();
  await expect(box).toContainText("nunca vai para quem foi a Psicologia");
  await expect(box.getByTestId("winback-stats")).toContainText("Hoje sairiam");
  const months = box.getByRole("textbox");
  await expect(months).toHaveValue("6");

  await on.check();
  await months.fill("1");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByTestId("messages-result")).toContainText(
    "entre 2 e 24",
  );
  await months.fill("9");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByTestId("messages-result")).toContainText("Guardado");
  const { data } = await admin()
    .from("message_settings")
    .select("winback_enabled, winback_months")
    .single();
  expect(data).toEqual({ winback_enabled: true, winback_months: 9 });
});

test("ligar o aviso da mensalidade por pagar e mudar os dias", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "admin");
  await page.goto("/definicoes/mensagens");
  const box = page.getByTestId("overdue-settings");
  const on = box.getByRole("checkbox", {
    name: "Avisar o cliente da mensalidade por pagar",
  });
  await expect(on).not.toBeChecked();
  await expect(box.getByTestId("overdue-stats")).toContainText("Hoje sairiam");
  const days = box.getByRole("textbox");
  await expect(days).toHaveValue("5");

  await on.check();
  await days.fill("0");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByTestId("messages-result")).toContainText(
    "entre 1 e 60",
  );
  await days.fill("7");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByTestId("messages-result")).toContainText("Guardado");
  const { data } = await admin()
    .from("message_settings")
    .select("pilates_overdue_enabled, pilates_overdue_days")
    .single();
  expect(data).toEqual({
    pilates_overdue_enabled: true,
    pilates_overdue_days: 7,
  });
});
